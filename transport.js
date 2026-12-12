// Camada de transporte: o jeito como os celulares trocam mensagens de uma sala.
//
// O resto do app fala só com esta interface e não sabe se, por baixo, a mensagem
// passa por um broker MQTT ou pelo Supabase Realtime. Sala nova tenta o Supabase
// primeiro (transport-supabase.js); se ele não responder, cai nos brokers MQTT, que
// ficam de reserva. O serviço escolhido vai no convite, então a sala inteira usa o mesmo.
//
// Tipos de mensagem (kind):
//   'state'  anfitrião -> todos      estado da sala            (o último fica guardado)
//   'host'   anfitrião -> todos      anfitrião online/offline  (o último fica guardado)
//   'card'   anfitrião -> 1 jogador  carta daquele jogador     (a última fica guardada)
//   'inbox'  jogador -> anfitrião    entrar, votar, sair...    (não fica guardado)
// Texto vazio ('') apaga o que estava guardado naquele tipo.
//
// O Broadcast do Supabase não guarda mensagens; o transport-supabase.js compensa isso
// sozinho (quem chega pede, o anfitrião reenvia), e o app não precisa saber.

import { BROKERS, topics, connect, connectFirst } from './net.js';
import { SUPABASE } from './config.js';

// Valor do convite para salas no Supabase (b=sb).
export const SUPABASE_SERVER = 'sb';

// O "servidor" de uma sala é: 'sb' (Supabase), o índice na lista BROKERS
// ou um endereço MQTT completo (só no ambiente de teste).
export const serverUrl = (s) => (typeof s === 'number' ? (BROKERS[s] ?? BROKERS[0]) : s);

export const isKnownServer = (s) => {
  if (s === SUPABASE_SERVER) return Boolean(SUPABASE?.url && SUPABASE?.key);
  return typeof s !== 'number' || Boolean(BROKERS[s]);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const KINDS = ['state', 'host', 'card', 'inbox'];

/**
 * Abre a sala e devolve (numa Promise) o transporte.
 *
 * @param {object} o
 * @param {string} o.room          id da sala
 * @param {'host'|'player'} o.role quem está abrindo
 * @param {string} [o.me]          id do jogador (só para role 'player'; recebe a própria carta)
 * @param {number|string|null} o.server  servidor do convite; null = anfitrião escolhe (Supabase, senão MQTT)
 * @param {string} [o.farewell]    mensagem (já cifrada) entregue se a conexão cair sem aviso:
 *                                 do anfitrião vai como 'host'; do jogador, como 'inbox'
 * @param {(tr) => void} [o.onReady]               conectou (ou reconectou): hora de republicar
 * @param {(kind: string, text: string) => void} [o.onMessage]
 * @param {(status: 'connecting'|'online'|'offline') => void} [o.onStatus]
 */
// O segundo parâmetro existe para os testes (Supabase falso, espera menor).
export async function openRoom(o, { supabase = SUPABASE, supabaseWaitMs = 6000, openMqtt = openMqttRoom } = {}) {
  if (o.server === SUPABASE_SERVER) {
    const { openSupabaseRoom } = await import('./transport-supabase.js');
    return openSupabaseRoom(o, supabase);
  }
  if (o.server == null && supabase?.url && supabase?.key) {
    // Sala nova: tenta o Supabase. Uma tentativa abandonada não mexe mais no app.
    let live = true;
    const guard = (fn) => (...args) => {
      if (live) fn?.(...args);
    };
    try {
      const { openSupabaseRoom } = await import('./transport-supabase.js');
      const tr = openSupabaseRoom(
        { ...o, onReady: guard(o.onReady), onMessage: guard(o.onMessage), onStatus: guard(o.onStatus) },
        supabase,
      );
      if (await Promise.race([tr.ready, sleep(supabaseWaitMs).then(() => false)])) return tr;
      live = false;
      tr.close();
    } catch (err) {
      live = false;
      console.warn('[impostor] Supabase indisponível, usando MQTT:', err?.message || err);
    }
  }
  return openMqtt(o);
}

function openMqttRoom({ room, role, me, server, farewell, onReady, onMessage, onStatus }) {
  const T = topics(room);
  const isHost = role === 'host';
  if (!isHost && !me) throw new Error('openRoom: jogador sem id');

  const kindOf = (topic) => {
    if (isHost) return topic === T.inbox ? 'inbox' : null;
    if (topic === T.state) return 'state';
    if (topic === T.host) return 'host';
    if (topic === T.card(me)) return 'card';
    return null;
  };

  const topicFor = (kind, to) => {
    switch (kind) {
      case 'state': return T.state;
      case 'host': return T.host;
      case 'inbox': return T.inbox;
      case 'card':
        if (!to) throw new Error('transporte: carta sem destinatário');
        return T.card(to);
      default:
        throw new Error(`transporte: tipo desconhecido "${kind}"`);
    }
  };

  let conn = null; // conexão MQTT atual

  const tr = {
    server,
    get connected() {
      return Boolean(conn?.connected);
    },
    // Envia na hora ou descarta (sem fila): a cada reconexão o app republica o estado
    // atual, então nada velho chega fora de ordem. Devolve se saiu.
    send(kind, text, { to } = {}) {
      if (!KINDS.includes(kind)) throw new Error(`transporte: tipo desconhecido "${kind}"`);
      if (!conn) return false;
      return conn.publish(topicFor(kind, to), text, kind !== 'inbox');
    },
    // Pede para reconectar já (voltou a internet, o app voltou para a frente).
    nudge() {
      conn?.nudge();
    },
    // Fecha na hora, sem avisar (dispara a mensagem de despedida).
    close() {
      conn?.close();
    },
    // Encerra com calma: entrega o que falta e não dispara a despedida.
    end() {
      return conn ? conn.end() : Promise.resolve();
    },
  };

  const will =
    farewell == null
      ? undefined
      : isHost
        ? { topic: T.host, payload: farewell, qos: 0, retain: true }
        : { topic: T.inbox, payload: farewell, qos: 0, retain: false };

  const opts = {
    will,
    subs: isHost ? [T.inbox] : [T.state, T.host, T.card(me)],
    onConnect: (c) => {
      conn = c;
      onReady?.(tr);
    },
    onMessage: (topic, text) => {
      const kind = kindOf(topic);
      if (kind) onMessage?.(kind, text);
    },
    onStatus,
  };

  if (server == null) {
    return connectFirst(BROKERS, opts).then(({ index, conn: c }) => {
      conn = c;
      tr.server = index;
      return tr;
    });
  }
  conn = connect({ ...opts, url: serverUrl(server) });
  return Promise.resolve(tr);
}
