// Testes do transporte Supabase (transport-supabase.js) sem rede: um Realtime falso, em
// memória, imita o que o cliente do Supabase faz (canal por sala, Broadcast sem guardar
// mensagens, Presence com entrada e saída). Confere o mesmo contrato do transporte MQTT:
// quem chega recebe o que estaria guardado, a carta só chega ao dono e a despedida
// chega quando alguém cai sem avisar.
import { openSupabaseRoom, SUPABASE_SERVER } from '../src/services/transport-supabase.js';
import { openRoom, isKnownServer } from '../src/services/transport.js';
import { randomId } from '../src/services/net.js';

let fails = 0;
const check = (cond, msg) => {
  if (cond) console.log(`  ✓ ${msg}`);
  else {
    fails++;
    console.log(`  ✗ ${msg}`);
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 2000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (fn()) return true;
    await sleep(10);
  }
  return fn();
}
const later = (fn) => setTimeout(fn, 5);

// ---------- Realtime falso ----------

const hub = new Map(); // nome do canal -> Set de canais conectados
const sent = []; //       tudo que passou pelo "servidor" (para conferir o que vaza)

class FakeChannel {
  constructor(client, name, config) {
    this.client = client;
    this.name = name;
    this.config = config;
    this.key = config.presence.key;
    this.handlers = [];
    this.meta = null;
    this.joined = false;
  }
  on(type, filter, cb) {
    this.handlers.push({ type, event: filter.event, cb });
    return this;
  }
  emit(type, event, payload) {
    for (const h of this.handlers) if (h.type === type && h.event === event) h.cb(payload);
  }
  peers() {
    return [...(hub.get(this.name) || [])].filter((c) => c !== this);
  }
  subscribe(cb) {
    this.statusCb = cb;
    later(() => this.join());
    return this;
  }
  join() {
    if (!this.client.online) return;
    if (!hub.has(this.name)) hub.set(this.name, new Set());
    hub.get(this.name).add(this);
    this.joined = true;
    this.statusCb?.('SUBSCRIBED');
  }
  // Cai (rede, app fechado): o servidor avisa a saída da Presence para os outros.
  drop(status) {
    if (!this.joined) return;
    this.joined = false;
    hub.get(this.name)?.delete(this);
    if (this.meta) {
      const left = this.meta;
      this.meta = null;
      for (const p of this.peers()) later(() => p.emit('presence', 'leave', { key: this.key, currentPresences: [], leftPresences: [left] }));
    }
    this.statusCb?.(status);
  }
  async track(meta) {
    this.meta = meta;
    for (const p of this.peers()) later(() => p.emit('presence', 'join', { key: this.key, newPresences: [meta] }));
    return 'ok';
  }
  async send({ type, event, payload }) {
    if (!this.joined) throw new Error('não está no canal');
    sent.push({ channel: this.name, event, payload });
    const copy = JSON.parse(JSON.stringify(payload));
    for (const p of this.peers()) later(() => p.emit(type, event, { type, event, payload: copy }));
    return 'ok';
  }
  async unsubscribe() {
    this.drop('CLOSED');
    return 'ok';
  }
}

class FakeClient {
  constructor(endpoint, opts) {
    this.endpoint = endpoint;
    this.opts = opts;
    this.online = true;
    this.chans = [];
  }
  channel(name, { config }) {
    const c = new FakeChannel(this, name, config);
    this.chans.push(c);
    return c;
  }
  isConnected() {
    return this.online;
  }
  // Batimento: o servidor responde, a não ser que a conexão tenha morrido calada (zombie).
  sendHeartbeat() {
    this.beats = (this.beats || 0) + 1;
    if (this.pendingHeartbeatRef) {
      this.pendingHeartbeatRef = null;
      this.loseNetwork();
      later(() => this.connect());
      return;
    }
    if (this.zombie) this.pendingHeartbeatRef = String(this.beats);
  }
  connect() {
    this.online = true;
    for (const c of this.chans) if (c.statusCb && !c.joined) later(() => c.join());
  }
  disconnect() {
    this.online = false;
    for (const c of this.chans) c.drop('CLOSED');
  }
  // Rede caiu: o canal dá erro e volta sozinho quando a rede voltar.
  loseNetwork() {
    this.online = false;
    for (const c of this.chans) c.drop('CHANNEL_ERROR');
  }
}

const cfg = { url: 'https://exemplo.supabase.co', key: 'sb_publishable_teste', Client: FakeClient };

function participant(o) {
  const got = [];
  const status = [];
  let readyCount = 0;
  const tr = openSupabaseRoom(
    { ...o, onReady: () => readyCount++, onMessage: (kind, text) => got.push({ kind, text }), onStatus: (s) => status.push(s) },
    cfg,
  );
  return {
    tr,
    got,
    status,
    get ready() {
      return readyCount;
    },
    has: (kind, text) => got.some((m) => m.kind === kind && m.text === text),
    count: (kind, text) => got.filter((m) => m.kind === kind && m.text === text).length,
    last: (kind) => [...got].reverse().find((m) => m.kind === kind)?.text,
  };
}
// Guarda o último cliente criado, para simular queda de rede.
const OrigChannel = FakeClient.prototype.channel;
FakeClient.prototype.channel = function (...a) {
  FakeClient.last = this;
  return OrigChannel.apply(this, a);
};

const room = randomId(12);

try {
  console.log('\nConexão');
  const host = participant({ room, role: 'host', farewell: 'host-off' });
  const hostClient = FakeClient.last;
  check(hostClient.endpoint === 'wss://exemplo.supabase.co/realtime/v1', 'conecta no Realtime do projeto');
  check(hostClient.opts.params.apikey === cfg.key, 'usa só a chave publicável');
  check((await host.tr.ready) === true && host.tr.connected && host.ready === 1, 'entra no canal e avisa que está pronto');
  check(hostClient.chans[0].name === `imp:v2:${room}`, 'um canal por sala (imp:v2:<sala>)');
  check(hostClient.chans[0].config.private === false && hostClient.chans[0].config.broadcast.self === false, 'canal público e sem eco para quem envia');
  check(host.status[0] === 'connecting' && host.status.at(-1) === 'online', 'mostra conectando e depois online');
  check(host.tr.server === SUPABASE_SERVER, 'o convite leva b=sb');

  host.tr.send('host', 'host-on');
  host.tr.send('state', 'S1');
  host.tr.send('card', 'C-p1', { to: 'p1' });
  host.tr.send('card', 'C-p2', { to: 'p2' });

  console.log('\nQuem chega depois recebe o que estaria guardado');
  const p1 = participant({ room, role: 'player', me: 'p1', farewell: 'off-p1' });
  const p1Client = FakeClient.last;
  const p2 = participant({ room, role: 'player', me: 'p2', farewell: 'off-p2' });
  const p2Client = FakeClient.last;
  check(await until(() => p1.has('state', 'S1') && p1.has('host', 'host-on') && p1.has('card', 'C-p1')), 'p1 recebe estado, anfitrião online e a própria carta');
  check(await until(() => p2.has('card', 'C-p2')), 'p2 recebe a própria carta');
  await sleep(50);
  check(!p1.has('card', 'C-p2') && !p2.has('card', 'C-p1'), 'ninguém recebe a carta do outro');
  check(host.got.length === 0, 'anfitrião não recebe as próprias mensagens');

  console.log('\nMensagens');
  p1.tr.send('inbox', 'hello-p1');
  check(await until(() => host.has('inbox', 'hello-p1')), 'jogador fala com o anfitrião');
  await sleep(30);
  check(!p2.got.some((m) => m.kind === 'inbox'), 'outro jogador não recebe o que é do anfitrião');
  host.tr.send('state', 'S2');
  check(await until(() => p1.last('state') === 'S2' && p2.last('state') === 'S2'), 'estado novo chega para todos');
  host.tr.send('card', '', { to: 'p1' });
  check(await until(() => p1.last('card') === ''), 'carta apagada chega vazia');
  const p1b = participant({ room, role: 'player', me: 'p1' });
  check(await until(() => p1b.has('state', 'S2')), 'quem volta recebe o estado mais novo');
  await sleep(50);
  check(!p1b.got.some((m) => m.kind === 'card'), 'carta apagada não é reenviada');
  check(!p1b.has('state', 'S1'), 'estado velho não é reenviado');
  await p1b.tr.end();

  console.log('\nO que passa pelo servidor');
  check(sent.every((m) => typeof m.payload === 'object' && !('farewell' in m.payload)), 'só vão as mensagens (já cifradas pelo app)');

  console.log('\nQueda e despedida');
  p2Client.loseNetwork();
  check(await until(() => host.has('inbox', 'off-p2')), 'queda do p2 entrega a despedida ao anfitrião');
  check(p2.status.at(-1) === 'connecting' && !p2.tr.connected, 'p2 mostra reconectando');
  const stateBefore = p2.count('state', 'S2');
  p2.tr.nudge();
  check(await until(() => p2.tr.connected && p2.ready === 2), 'p2 volta sozinho e avisa que está pronto de novo');
  check(await until(() => p2.count('state', 'S2') > stateBefore), 'na volta, p2 recebe o estado de novo');
  console.log('\nTela apagada e acesa de novo');
  const syncsBefore = p1.count('state', 'S2');
  p1.tr.nudge();
  check(await until(() => p1.count('state', 'S2') > syncsBefore), 'ao acender a tela, o jogador pede o estado de novo');
  p1Client.zombie = true;
  const readyBefore = p1.ready;
  p1.tr.nudge();
  check(p1Client.pendingHeartbeatRef, 'conexão que parece viva é testada na hora');
  check(await until(() => p1.ready > readyBefore, 6000), 'sem resposta do servidor em 3 s, reconecta e entra de novo');
  p1Client.zombie = false;
  for (let i = host.got.length - 1; i >= 0; i--) if (host.got[i].text === 'off-p1') host.got.splice(i, 1);
  await p1.tr.end();
  await sleep(50);
  check(!host.has('inbox', 'off-p1'), 'saída com calma não entrega a despedida');
  check(p1.tr.send('inbox', 'x') === false, 'depois de sair, envio é descartado');
  host.tr.close();
  check(await until(() => p2.has('host', 'host-off')), 'queda do anfitrião chega aos jogadores');

  console.log('\nErros de uso');
  let threw = false;
  try { p2.tr.send('nada', 'x'); } catch { threw = true; }
  check(threw, 'tipo desconhecido dá erro');
  threw = false;
  try { p2.tr.send('card', 'x'); } catch { threw = true; }
  check(threw, 'carta sem destinatário dá erro');
  threw = false;
  try { openSupabaseRoom({ room, role: 'player' }, cfg); } catch { threw = true; }
  check(threw, 'jogador sem id dá erro');
  threw = false;
  try { openSupabaseRoom({ room, role: 'host' }, { ...cfg, key: '' }); } catch { threw = true; }
  check(threw, 'sem chave dá erro');
  await p2.tr.end();

  console.log('\nEscolha do serviço numa sala nova');
  check(isKnownServer(SUPABASE_SERVER) === true, 'convite b=sb é aceito');
  const viaSb = await openRoom({ room: randomId(12), role: 'host', server: null }, { supabase: cfg });
  check(viaSb.server === SUPABASE_SERVER && viaSb.connected, 'sala nova usa o Supabase quando ele responde');
  await viaSb.end();
  class DeadClient extends FakeClient {
    constructor(...a) {
      super(...a);
      this.online = false;
    }
  }
  const late = [];
  const fellBack = await openRoom(
    { room: randomId(12), role: 'host', server: null, onStatus: (s) => late.push(s) },
    { supabase: { ...cfg, Client: DeadClient }, supabaseWaitMs: 100, openMqtt: async (o) => ({ server: 0, opts: o }) },
  );
  check(fellBack.server === 0, 'sem resposta do Supabase, cai nos brokers MQTT');
  const before = late.length;
  DeadClient.prototype.connect.call(FakeClient.last);
  await sleep(50);
  check(late.length === before, 'a tentativa abandonada não mexe mais no app');
  const noCfg = await openRoom({ room: randomId(12), role: 'host', server: null }, { supabase: {}, openMqtt: async () => ({ server: 1 }) });
  check(noCfg.server === 1, 'sem configuração do Supabase, vai direto para o MQTT');
} catch (err) {
  fails++;
  console.log(`  ✗ erro inesperado: ${err?.stack || err}`);
}

console.log(fails ? `\n${fails} falha(s).` : '\nTudo certo.');
process.exit(fails ? 1 : 0);
