// Sala com QR: nome repetido ganha número, quem caiu não entra no sorteio da rodada seguinte
// e quem só tem o link não consegue pegar a carta de outra pessoa.
import { setup, sleep } from './lib.mjs';
import mqtt from './mqtt-node.mjs';
import * as net from '../src/services/net.js';

const { check, phone, createRoom, join, cards, click, s, finish } = await setup();
const lsHost = (p) => p.page.evaluate(() => JSON.parse(localStorage.getItem('impostor:anfitriao')));
try {
  const host = await phone('Lucas');
  const invite = await createRoom(host);
  const ana = await phone('Ana');
  const bia = await phone('Bia');
  const caio = await phone('Caio');
  const ana2 = await phone('Ana');
  for (const p of [ana, bia, caio, ana2]) await join(p, invite);
  await host.page.waitForFunction(() => document.querySelector('.screen--lobby .count')?.textContent.trim() === '5');

  console.log('\n1. Nome repetido');
  const names = (await lsHost(host)).players.map((p) => p.name);
  check(names.includes('Ana') && names.includes('Ana 2'), `a segunda Ana aparece como "Ana 2" (${names.join(', ')})`);

  console.log('\n2. Carta de outra pessoa');
  await click(host, '[data-act=start]');
  await cards([host, ana, bia, caio, ana2], 1);
  const h = new URLSearchParams(new URL(invite).hash.slice(1));
  const key = await net.importRoomKey(h.get('k'));
  const room = h.get('r');
  const c = mqtt.connect(s.brokerUrl);
  await new Promise((r) => c.on('connect', r));
  const got = new Map();
  c.on('message', (t, p) => got.set(t, p.toString()));
  await new Promise((r) => c.subscribe(`jogo-impostor/v1/${room}/#`, r));
  await sleep(600);
  const st = await net.unseal(key, got.get(`jogo-impostor/v1/${room}/s`));
  const anaId = st.players.find((p) => p.name === 'Ana').id;
  const kp = await net.newKeyPair();
  got.delete(`jogo-impostor/v1/${room}/c/${anaId}`);
  c.publish(`jogo-impostor/v1/${room}/i`, await net.seal(key, { t: 'hello', id: anaId, name: 'Ana', pub: kp.pub, cid: 'x' }));
  await sleep(2500);
  let stolen = null;
  const box = got.get(`jogo-impostor/v1/${room}/c/${anaId}`);
  if (box && st.host?.pub) {
    try { stolen = await net.unseal(await net.deriveShared(kp.priv, st.host.pub), box); } catch { /* não abriu */ }
  }
  check(!stolen, 'quem só tem o link não lê a carta da Ana com uma chave nova');
  const forged = (await lsHost(host)).players.find((p) => p.id === anaId);
  check(forged && forged.on, 'a Ana continua na roda, com a chave dela');
  c.end(true);

  console.log('\n3. Quem caiu fica fora da rodada seguinte');
  await click(host, '[data-act=reveal]');
  await host.page.waitForSelector('.screen--guess, .screen--reveal');
  if (await host.page.$('[data-act=reveal-word]')) await click(host, '[data-act=reveal-word]');
  await host.page.waitForSelector('.screen--reveal');
  await caio.page.close();
  await caio.ctx.close();
  await click(host, '[data-act=lobby]');
  await host.page.waitForFunction(() => document.querySelector('.screen--lobby')?.innerText.includes('sem conexão'), { timeout: 30000 });
  // Queda curta (tela que apagou) ainda entra; depois de 25 s fora, fica pra próxima.
  await sleep(26_000);
  await click(host, '[data-act=start]');
  await host.page.waitForSelector('.screen--round[data-round="2"]');
  const H = await lsHost(host);
  const caioId = H.players.find((p) => p.name === 'Caio').id;
  check(!H.round.participants.includes(caioId), 'Caio, sem conexão, não entra no sorteio da rodada 2');
  check(H.round.participants.length === 4 && H.round.first !== caioId && !H.round.impostors.includes(caioId), 'rodada 2 com as 4 pessoas conectadas');
  await finish();
} catch (e) {
  await finish(e);
}
