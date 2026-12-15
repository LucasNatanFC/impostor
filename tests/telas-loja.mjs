// Telas pros prints da loja, no modo de um celular só (mesmos nomes dos prints antigos).
// Rodada 1: a roda pega o impostor e ele erra o palpite. Rodada 2: o migué colou.
import { setup, sleep } from './lib.mjs';

const T = await setup();
const { s, check, phone, shot, click, finish } = T;
const NAMES = ['Ana', 'Bia', 'Caio', 'Duda', 'Léo'];

try {
  const p = await phone('loja');
  await p.page.goto(s.appUrl);
  // Rodada 1 já sorteada, com palavra curta (cabe numa linha no print) e impostor que não é o primeiro da roda.
  await p.page.evaluate(async (names) => {
    const L = await import('/local.js');
    let G;
    do {
      G = L.newGame(names);
      L.startRound(G);
    } while (G.round.word.length > 10 || G.round.word.includes(' ') || G.round.impostors[0] === G.round.participants[0]);
    localStorage.setItem('impostor:celular-so', JSON.stringify(G));
  }, NAMES);
  await p.page.reload();
  await click(p, '[data-act=local]');
  const state = () => p.page.evaluate(() => JSON.parse(localStorage.getItem('impostor:celular-so')));
  const nameOf = (G, id) => G.names?.[id] ?? G.players.find((x) => x.id === id)?.name;
  let shotCard = false;
  let shotVote = false;

  async function round(n, caught) {
    if (n > 1) await click(p, '[data-act=local-start]');
    await p.page.waitForSelector('[data-act=local-ready]');
    let G = await state();
    const r = G.round;
    for (let i = 0; i < r.participants.length; i++) {
      await click(p, '[data-act=local-ready]');
      await p.page.waitForSelector('[data-slip]');
      const id = r.participants[i];
      const box = await p.page.$eval('[data-slip]', (el) => {
        const b = el.getBoundingClientRect();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      });
      await p.page.touchscreen.touchStart(box.x, box.y);
      await sleep(500);
      if (r.impostors.includes(id) && !shotCard) {
        await shot(p, 'loja-carta-impostor');
        shotCard = true;
      } else if (!r.impostors.includes(id) && n === 1 && i === 0) await shot(p, 'loja-carta-palavra');
      await p.page.touchscreen.touchEnd();
      await sleep(150);
      await click(p, '[data-act=local-seen]');
    }
    await click(p, '[data-act=local-vote]');
    G = await state();
    const imp = r.impostors[0];
    const innocent = r.participants.find((id) => !r.impostors.includes(id));
    const other = r.participants.find((id) => !r.impostors.includes(id) && id !== innocent);
    for (const voter of r.participants) {
      await click(p, '[data-act=local-ready]');
      await p.page.waitForSelector('.screen--vote');
      const target = caught ? (voter === imp ? innocent : imp) : (voter === innocent ? other : innocent);
      await click(p, `[data-act=local-pick][data-id="${target}"]`);
      if (n === 2 && !shotVote) {
        await sleep(500);
        await shot(p, 'loja-votacao');
        shotVote = true;
      }
      await click(p, '[data-act=local-confirm]');
    }
    if (caught) {
      await click(p, '[data-act=local-ready]');
      await p.page.waitForSelector('#palpite');
      await p.page.type('#palpite', 'xyzw');
      await p.page.keyboard.press('Enter');
    }
    await p.page.waitForSelector('.screen--reveal, [data-verdict]');
    await sleep(1200);
    const face = await p.page.$eval('.verdict [data-face]', (el) => el.dataset.face).catch(() => null);
    check(face === (caught ? 'flagra' : 'assobiando'), `rodada ${n}: o É aparece ${face}`);
    await shot(p, caught ? 'loja-pego' : 'loja-enganou');
    console.log(`  rodada ${n}: impostor ${nameOf(G, imp)}, "${await p.page.$eval('[data-verdict]', (el) => el.textContent)}"`);
  }

  await round(1, true);
  await round(2, false);
  await click(p, '[data-act=menu]');
  await p.page.waitForSelector('[data-ret=score]');
  await sleep(300);
  await click(p, '[data-ret=score]');
  await p.page.waitForSelector('[data-awards]');
  await sleep(900);
  await shot(p, 'loja-premios');
  check(true, 'telas da loja salvas');
  await finish();
} catch (err) {
  await finish(err);
}
