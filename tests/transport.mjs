// Testes da camada de transporte (transport.js) contra um broker MQTT local, sem navegador.
// Confere o que o jogo espera de qualquer transporte: quem recebe o quê, o que fica
// guardado para quem chega depois, como apagar e a despedida quando a conexão cai.
import { startServers } from './serve.mjs';

import { register } from 'node:module';

// O app carrega o MQTT feito para o navegador (vendor/mqtt.esm.js). Aqui, sem navegador,
// troca só esse arquivo pelo pacote mqtt do Node (a mesma biblioteca, versão para servidor),
// pelo WebSocket nativo do Node (tests/mqtt-node.mjs).
register(
  'data:text/javascript,' +
    encodeURIComponent(`
      export async function resolve(spec, ctx, next) {
        if (spec.endsWith('/vendor/mqtt.esm.js')) return next(${JSON.stringify(new URL('./mqtt-node.mjs', import.meta.url).href)}, ctx);
        return next(spec, ctx);
      }`),
  import.meta.url,
);
const { openRoom, serverUrl, isKnownServer } = await import('../src/services/transport.js');
const { BROKERS, randomId } = await import('../src/services/net.js');

let fails = 0;
const check = (cond, msg) => {
  if (cond) console.log(`  ✓ ${msg}`);
  else {
    fails++;
    console.log(`  ✗ ${msg}`);
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Espera até a condição valer (ou desiste depois de um tempo).
async function until(fn, ms = 4000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (fn()) return true;
    await sleep(25);
  }
  return fn();
}

// Abre um participante e guarda tudo que ele recebe.
async function participant(o) {
  const got = [];
  const status = [];
  let readyCount = 0;
  const tr = await openRoom({
    ...o,
    onReady: () => readyCount++,
    onMessage: (kind, text) => got.push({ kind, text }),
    onStatus: (s) => status.push(s),
  });
  return {
    tr,
    got,
    status,
    get ready() {
      return readyCount;
    },
    has: (kind, text) => got.some((m) => m.kind === kind && m.text === text),
    last: (kind) => [...got].reverse().find((m) => m.kind === kind)?.text,
  };
}

const s = await startServers({ appPort: 8091, brokerPort: 9011 });
const server = s.brokerUrl;
const room = randomId(12);
const other = randomId(12);

try {
  console.log('\nEndereço do servidor');
  check(serverUrl(0) === BROKERS[0], 'índice 0 vira o primeiro broker');
  check(serverUrl(99) === BROKERS[0], 'índice desconhecido cai no primeiro broker');
  check(serverUrl('ws://x') === 'ws://x', 'endereço completo passa direto');
  check(isKnownServer(0) && !isKnownServer(BROKERS.length), 'só aceita índices da lista');

  console.log('\nAnfitrião abre a sala');
  const host = await participant({ room, role: 'host', server, farewell: 'host-off' });
  check(await until(() => host.ready === 1 && host.tr.connected), 'conecta e avisa que está pronto');
  check(host.status.includes('connecting') && host.status.at(-1) === 'online', 'mostra conectando e depois online');
  check(host.tr.server === server, 'guarda o servidor usado');
  check(host.tr.send('host', 'host-on'), 'envia "anfitrião online"');
  check(host.tr.send('state', 'S1'), 'envia o estado');
  check(host.tr.send('card', 'C-p1', { to: 'p1' }), 'envia a carta do p1');
  await sleep(150);

  console.log('\nJogadores chegam depois e recebem o que ficou guardado');
  const p1 = await participant({ room, role: 'player', me: 'p1', server, farewell: 'off-p1' });
  const p2 = await participant({ room, role: 'player', me: 'p2', server, farewell: 'off-p2' });
  const intruder = await participant({ room: other, role: 'player', me: 'p1', server });
  check(await until(() => p1.has('state', 'S1') && p1.has('host', 'host-on')), 'p1 recebe estado e anfitrião online');
  check(await until(() => p1.has('card', 'C-p1')), 'p1 recebe a própria carta');
  check(await until(() => p2.has('state', 'S1')), 'p2 recebe o estado');
  await sleep(200);
  check(!p2.got.some((m) => m.kind === 'card'), 'p2 não recebe a carta do p1');
  check(intruder.got.length === 0, 'outra sala não recebe nada desta');
  check(host.got.length === 0, 'anfitrião não recebe o próprio estado');

  console.log('\nJogador fala com o anfitrião');
  check(p1.tr.send('inbox', 'hello-p1'), 'p1 envia para o anfitrião');
  check(await until(() => host.has('inbox', 'hello-p1')), 'anfitrião recebe');
  await sleep(150);
  check(!p2.got.some((m) => m.kind === 'inbox'), 'outro jogador não vê o que p1 mandou');

  console.log('\nAtualizações e apagar');
  host.tr.send('state', 'S2');
  check(await until(() => p1.last('state') === 'S2' && p2.last('state') === 'S2'), 'estado novo chega para todos');
  host.tr.send('card', '', { to: 'p1' });
  check(await until(() => p1.last('card') === ''), 'carta apagada chega vazia');
  const p1b = await participant({ room, role: 'player', me: 'p1', server });
  await until(() => p1b.has('state', 'S2'));
  await sleep(200);
  check(p1b.has('state', 'S2') && !p1b.got.some((m) => m.kind === 'card' && m.text), 'quem chega depois não vê a carta apagada');
  await p1b.tr.end();

  console.log('\nErros de uso');
  let threw = false;
  try { host.tr.send('nada', 'x'); } catch { threw = true; }
  check(threw, 'tipo desconhecido dá erro');
  threw = false;
  try { host.tr.send('card', 'x'); } catch { threw = true; }
  check(threw, 'carta sem destinatário dá erro');
  threw = false;
  try { await openRoom({ room, role: 'player', server }); } catch { threw = true; }
  check(threw, 'jogador sem id dá erro');

  console.log('\nDespedida quando a conexão cai');
  p2.tr.close();
  check(await until(() => host.has('inbox', 'off-p2')), 'queda do p2 avisa o anfitrião');
  await p1.tr.end();
  await sleep(300);
  check(!host.has('inbox', 'off-p1'), 'saída com calma não dispara a despedida');
  check(!p1.tr.connected && p1.tr.send('inbox', 'x') === false, 'depois de fechar, envio é descartado');
  host.tr.close();
  check(intruder.got.length === 0, 'outra sala segue sem nada');
  const late = await participant({ room, role: 'player', me: 'p3', server });
  check(await until(() => late.has('host', 'host-off')), 'queda do anfitrião fica guardada como offline');
  await late.tr.end();
  await intruder.tr.end();
} catch (err) {
  fails++;
  console.log(`  ✗ erro inesperado: ${err?.stack || err}`);
} finally {
  await s.close();
}

console.log(fails ? `\n${fails} falha(s).` : '\nTudo certo.');
process.exit(fails ? 1 : 0);
