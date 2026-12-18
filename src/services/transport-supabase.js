// Transporte pelo Supabase Realtime (Broadcast + Presence).
//
// Mesma interface do transporte MQTT (ver transport.js). Diferenças que este arquivo
// esconde do resto do app:
//   - O Broadcast não guarda mensagens. Quem entra pede um "sync" e o anfitrião reenvia
//     a última mensagem de cada tipo (estado, anfitrião online e a carta daquela pessoa).
//   - Não existe "will" (mensagem de despedida do MQTT). Cada um registra a própria
//     despedida na Presence; quando alguém some sem avisar, os outros entregam essa
//     despedida ao app, como o broker MQTT faria. Quem sai com calma avisa antes ("quiet")
//     e a despedida não é entregue.
// Tudo que passa aqui já vai cifrado pelo app; o Supabase só repassa.

import { RealtimeClient } from '../vendor/realtime.esm.js';
import { randomId } from './net.js';

export const SUPABASE_SERVER = 'sb';

const channelName = (room) => `imp:v2:${room}`;
const KINDS = ['state', 'host', 'card', 'inbox'];

/**
 * @param {object} o  os mesmos campos de openRoom (room, role, me, farewell, onReady, onMessage, onStatus)
 * @param {object} cfg
 * @param {string} cfg.url   URL do projeto (https://<ref>.supabase.co)
 * @param {string} cfg.key   chave publicável
 * @param {Function} [cfg.Client]  construtor do cliente Realtime (os testes trocam por um falso)
 * @returns transporte, com `ready` (Promise da primeira conexão)
 */
export function openSupabaseRoom({ room, role, me, farewell, onReady, onMessage, onStatus }, { url, key, Client = RealtimeClient }) {
  const isHost = role === 'host';
  if (!isHost && !me) throw new Error('openRoom: jogador sem id');
  if (!url || !key) throw new Error('transporte Supabase: falta url ou chave');

  const endpoint = `${url.replace(/^http/, 'ws').replace(/\/+$/, '')}/realtime/v1`;
  const client = new Client(endpoint, { params: { apikey: key }, heartbeatIntervalMs: 15000 });
  const myKey = `${isHost ? 'h' : 'p'}:${randomId(10)}`;
  const channel = client.channel(channelName(room), {
    config: { broadcast: { self: false, ack: false }, presence: { key: myKey, enabled: true }, private: false },
  });

  let joined = false;
  let ended = false;
  let probe = null;
  const quiet = new Set(); //   quem avisou que saiu com calma
  const last = new Map(); //    anfitrião: última mensagem de cada tipo ('state', 'host', 'card:<id>')
  let markReady;
  const ready = new Promise((r) => (markReady = r));

  const status = (s) => onStatus?.(s);
  const deliver = (kind, text) => onMessage?.(kind, text);

  const rawSend = (event, payload) => {
    if (!joined) return false;
    channel.send({ type: 'broadcast', event, payload }).catch(() => {});
    return true;
  };

  channel.on('broadcast', { event: 'm' }, ({ payload }) => {
    const { k, to, x } = payload || {};
    if (typeof x !== 'string' || !KINDS.includes(k)) return;
    if (isHost) {
      if (k === 'inbox') deliver('inbox', x);
    } else if (k === 'state' || k === 'host') {
      deliver(k, x);
    } else if (k === 'card' && to === me) {
      deliver('card', x);
    }
  });

  // Alguém chegou (ou voltou) e pediu o que estaria "guardado".
  channel.on('broadcast', { event: 'sync' }, ({ payload }) => {
    if (!isHost || !joined) return;
    for (const kind of ['host', 'state']) {
      const x = last.get(kind);
      if (x) rawSend('m', { k: kind, x });
    }
    const id = payload?.me;
    const card = typeof id === 'string' && last.get(`card:${id}`);
    if (card) rawSend('m', { k: 'card', to: id, x: card });
  });

  channel.on('broadcast', { event: 'quiet' }, ({ payload }) => {
    if (typeof payload?.key === 'string') quiet.add(payload.key);
  });

  // Alguém sumiu: entrega a despedida que ele deixou, como o "will" do MQTT.
  channel.on('presence', { event: 'leave' }, ({ key: who, currentPresences, leftPresences }) => {
    if (ended || who === myKey || quiet.has(who)) return;
    if (currentPresences?.length) return; // voltou com a mesma chave
    for (const p of leftPresences || []) {
      if (typeof p?.farewell !== 'string') continue;
      if (isHost && p.role === 'player') deliver('inbox', p.farewell);
      if (!isHost && p.role === 'host') deliver('host', p.farewell);
    }
  });

  const tr = {
    server: SUPABASE_SERVER,
    ready,
    get connected() {
      return joined;
    },
    send(kind, text, { to } = {}) {
      if (!KINDS.includes(kind)) throw new Error(`transporte: tipo desconhecido "${kind}"`);
      if (kind === 'card' && !to) throw new Error('transporte: carta sem destinatário');
      if (isHost && kind !== 'inbox') last.set(kind === 'card' ? `card:${to}` : kind, text);
      return rawSend('m', kind === 'card' ? { k: kind, to, x: text } : { k: kind, x: text });
    },
    // Voltou pra frente (tela acendeu) ou a internet voltou.
    nudge() {
      if (ended) return;
      if (!client.isConnected()) {
        client.connect();
        return;
      }
      // Com a tela apagada a conexão pode ter morrido sem o app perceber: testa agora,
      // e se o servidor não responder em 3 s, reconecta (o canal entra de novo sozinho).
      clearTimeout(probe);
      if (!client.pendingHeartbeatRef) client.sendHeartbeat?.();
      probe = setTimeout(() => {
        if (!ended && client.pendingHeartbeatRef) client.sendHeartbeat?.();
      }, 3000);
      // Jogador: pede de novo o que estaria guardado (estado, carta), caso algo tenha passado.
      if (!isHost) rawSend('sync', { me });
    },
    // Fecha na hora, sem avisar: os outros recebem a despedida.
    close() {
      ended = true;
      clearTimeout(probe);
      joined = false;
      client.disconnect();
    },
    // Encerra com calma: avisa que está saindo e não dispara a despedida.
    async end() {
      if (ended) return;
      if (joined) rawSend('quiet', { key: myKey });
      ended = true;
      clearTimeout(probe);
      joined = false;
      await Promise.race([channel.unsubscribe().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
      client.disconnect();
    },
  };

  channel.subscribe((s) => {
    if (ended) return;
    if (s === 'SUBSCRIBED') {
      joined = true;
      channel.track({ role: isHost ? 'host' : 'player', id: me ?? null, farewell: farewell ?? null }).catch(() => {});
      status('online');
      if (!isHost) rawSend('sync', { me });
      markReady(true);
      onReady?.(tr);
    } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') {
      joined = false;
      status('connecting');
    } else if (s === 'CLOSED') {
      joined = false;
      status('offline');
    }
  });
  status('connecting');
  return tr;
}
