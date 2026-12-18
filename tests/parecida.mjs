// Teste ponta a ponta do modo "palavra parecida": o impostor recebe uma palavra parecida
// com a da roda e não sabe que é o impostor.
//   npm install && npm test
import { setup, sleep } from './lib.mjs';
import { pairsFor } from '../src/game/pairs.js';
import { normalize } from '../src/game/rules.js';

const {
  check, phone, shot, click, text, waitText, createRoom, join, cards, vote, waitVoted, verdictOf,
  guess, wordHidden, finish,
} = await setup();

const same = (a, b) => normalize(a) === normalize(b);
const isPair = (a, b, cat, level) => pairsFor(cat, level)
  .some(({ pair: [x, y] }) => (same(x, a) && same(y, b)) || (same(x, b) && same(y, a)));
const sloppy = (w) => w.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Separa as cartas da rodada: a palavra da maioria (roda) e quem tem a outra (impostor).
function split(cs) {
  const list = Object.entries(cs).filter(([, c]) => !c.judge);
  const count = {};
  for (const [, c] of list) count[c.word] = (count[c.word] || 0) + 1;
  const words = Object.keys(count).sort((a, b) => count[b] - count[a]);
  const [roda, imp] = words;
  return { roda, imp, impostors: list.filter(([, c]) => c.word === imp).map(([n]) => n), words };
}

async function holdSlip(p, file) {
  const box = await p.page.$eval('[data-slip]', (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await p.page.touchscreen.touchStart(box.x, box.y);
  await sleep(450);
  await shot(p, file);
  await p.page.touchscreen.touchEnd();
}

try {
  console.log('\n1. Ligar a palavra parecida');
  const host = await phone('Lucas');
  const invite = await createRoom(host);
  const ana = await phone('Ana');
  const bia = await phone('Bia');
  const caio = await phone('Caio');
  for (const p of [ana, bia, caio]) await join(p, invite);
  await waitText(host, '.screen--lobby .count', '4');
  check(!!(await host.page.$('input[data-act=hint]')), 'no modo clássico, existe a dica pro impostor');
  await click(host, 'input[data-act=similar]');
  await host.page.waitForFunction(() => !document.querySelector('input[data-act=hint]'));
  check(true, 'com palavra parecida, a dica pro impostor some (ele nem sabe que é o impostor)');
  const all = [host, ana, bia, caio];

  console.log('\n2. Rodada 1: o impostor recebe uma palavra parecida');
  await click(host, '[data-act=start]');
  const c1 = await cards(all, 1);
  const r1 = split(c1);
  check(Object.values(c1).every((c) => !c.impostor && c.word), 'ninguém recebe "você é o impostor": todo mundo vê só uma palavra');
  check(r1.words.length === 2 && r1.impostors.length === 1, `3 pessoas com "${r1.roda}" e 1 com "${r1.imp}"`);
  check(isPair(r1.roda, r1.imp, 'tudo', 'medio'), 'as duas palavras formam um par da lista (nível médio)');
  const impPhone = all.find((p) => p.name === r1.impostors[0]);
  const civPhone = all.find((p) => p !== impPhone && p !== host);
  check(!!(await impPhone.page.$('[data-similar-note]')) && !!(await civPhone.page.$('[data-similar-note]')), 'todo mundo é avisado de que alguém tem uma palavra parecida');
  await holdSlip(impPhone, '30-parecida-carta-impostor');
  await holdSlip(civPhone, '30b-parecida-carta-roda');

  console.log('\n3. Votação, palpite e revelação');
  await click(host, '[data-act=vote-open]');
  for (const p of all) await p.page.waitForSelector('.screen--vote');
  for (const p of all) await vote(p, p === impPhone ? civPhone.name : impPhone.name);
  await waitVoted(host, 4, 4);
  await click(host, '[data-act=reveal]');
  check(await wordHidden(civPhone, r1.roda), 'na hora do palpite, a palavra da roda fica escondida');
  await impPhone.page.waitForSelector('form[data-form=guess]');
  check((await text(impPhone, 'form[data-form=guess] .field-label')) === 'Qual era a palavra da roda?', 'o impostor descobre que era o impostor e chuta a palavra da roda');
  await guess(impPhone, sloppy(r1.roda));
  for (const p of all) {
    const v = await verdictOf(p);
    if (v?.kind !== 'stolen') check(false, `${p.name} devia ver a vitória roubada (viu "${v?.text}")`);
  }
  check(true, 'acertou a palavra da roda: rouba a vitória');
  check((await text(civPhone, '[data-word]')) === r1.roda && (await text(civPhone, '[data-imp-word]')) === r1.imp,
    'a revelação mostra as duas palavras');
  await sleep(800);
  await shot(civPhone, '31-parecida-revelacao', true);

  console.log('\n4. Juiz com palavra parecida');
  await click(host, '[data-act=lobby]');
  await click(host, 'input[data-act=judge]');
  await host.page.waitForFunction(() => document.querySelector('input[data-act=judge]').checked);
  await click(host, '[data-act=start]');
  let judge = null;
  for (let i = 0; i < 50 && !judge; i++) {
    for (const p of all) if (await p.page.$('.screen--judge form[data-form=judge]')) judge = p;
    if (!judge) await sleep(150);
  }
  check(!!judge, `${judge?.name} é o juiz e vê o formulário`);
  check(!!(await judge.page.$('#palavra-impostor')) && !(await judge.page.$('#tema')), 'o juiz escreve a palavra da roda e a do impostor (sem tema)');
  await judge.page.type('#palavra', 'Carro');
  await judge.page.type('#palavra-impostor', 'carro');
  await click(judge, 'form[data-form=judge] button[type=submit]');
  await sleep(300);
  check(await judge.page.$eval('#palavra-impostor', (el) => el.classList.contains('is-empty')), 'a palavra do impostor não pode ser igual à da roda');
  await judge.page.$eval('#palavra-impostor', (el) => { el.value = ''; });
  await judge.page.type('#palavra-impostor', 'ônibus');
  await shot(judge, '32-juiz-parecida');
  await click(judge, 'form[data-form=judge] button[type=submit]');
  const c2 = await cards(all, 2);
  const r2 = split(c2);
  check(r2.roda === 'Carro' && r2.imp === 'Ônibus' && r2.impostors.length === 1, `2 pessoas com "Carro" e 1 com "Ônibus" (${JSON.stringify(r2)})`);
  check((await judge.page.$eval('[data-judge-impword]', (el) => el.textContent.trim())) === 'Ônibus', 'o juiz vê a palavra do impostor');

  await click(host, '[data-act=reveal]');
  const imp2 = all.find((p) => p.name === r2.impostors[0]);
  await guess(imp2, 'Caminhão');
  const watcher = all.find((p) => p !== imp2 && p !== judge);
  await verdictOf(watcher);
  check((await text(watcher, '[data-word]')) === 'Carro' && (await text(watcher, '[data-imp-word]')) === 'Ônibus', 'revelação com juiz mostra as duas palavras');

  console.log('\n5. Sugestão do juiz em par');
  await click(host, '[data-act=start]');
  let judge3 = null;
  for (let i = 0; i < 50 && !judge3; i++) {
    for (const p of all) if (await p.page.$('.screen--judge form[data-form=judge]')) judge3 = p;
    if (!judge3) await sleep(150);
  }
  await click(judge3, '[data-act=suggest]');
  const a = await judge3.page.$eval('#palavra', (el) => el.value);
  const b = await judge3.page.$eval('#palavra-impostor', (el) => el.value);
  check(isPair(a, b, 'tudo', 'medio'), `"Sugerir" preenche um par inteiro (${a} / ${b})`);

  await finish();
} catch (err) {
  await finish(err);
}
