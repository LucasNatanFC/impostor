// Segurança: nome e palpite com HTML não podem virar HTML na tela de ninguém.
// Um convidado entra com um nome que é uma tag, o impostor chuta outra tag, e a cada fase
// o teste confere em todos os celulares que nenhum elemento novo apareceu (só o texto).
// Quem criou a sala joga em inglês, pra cobrir as frases traduzidas também.
//   node tests/run.mjs injecao
import { setup } from './lib.mjs';

const { check, phone, click, waitText, createRoom, join, cards, vote, waitVoted, guess, finish } = await setup();

const EVIL = '<i data-x>Zé</i>'; // 16 letras: cabe no limite de 20 do nome
const EVIL_GUESS = '<b data-x>palpite</b>';

// Nada com data-x na página e nenhum script rodou; o texto da tag aparece como texto
// (menos na tela do próprio dono do nome, que nem sempre mostra o próprio nome).
async function clean(phones, label, mustShow = null) {
  for (const p of phones) {
    const show = mustShow === EVIL && p.name === EVIL ? null : mustShow;
    const r = await p.page.evaluate((show) => ({
      tag: !!document.querySelector('[data-x]'),
      ran: !!window.__xss,
      shown: show ? document.body.innerText.includes(show) : true,
    }), show);
    check(!r.tag && !r.ran, `${label}: sem HTML injetado no celular de ${p.label}`);
    if (show) check(r.shown, `${label}: ${p.label} vê o texto como texto`);
  }
}

try {
  console.log('\n1. Sala com um nome que é HTML');
  const host = await phone('Lucas');
  await host.page.evaluateOnNewDocument(() => localStorage.setItem('migue:idioma', 'en'));
  const invite = await createRoom(host);
  const ana = await phone('Ana');
  const bia = await phone('Bia');
  const evil = await phone(EVIL);
  host.label = 'Lucas (inglês)';
  ana.label = 'Ana';
  bia.label = 'Bia';
  evil.label = 'quem tem o nome com HTML';
  for (const p of [ana, bia, evil]) await join(p, invite);
  await waitText(host, '.screen--lobby .count', '4');
  for (const p of [ana, bia]) await waitText(p, '.screen--wait .count', '4');
  const all = [host, ana, bia, evil];
  await clean(all, 'sala', EVIL);

  console.log('\n2. Rodada e votação');
  await click(host, '[data-act=start]');
  const cs = await cards(all, 1);
  const imps = Object.keys(cs).filter((n) => cs[n].impostor);
  check(imps.length === 1, `rodada 1: um impostor (${imps.join(', ')})`);
  await clean(all, 'carta');
  await click(host, '[data-act=vote-open]');
  for (const p of all) await p.page.waitForSelector('.screen--vote');
  await clean(all, 'votação', EVIL);
  const imp = all.find((p) => p.name === imps[0]);
  const other = imp === evil ? ana : evil;
  for (const p of all) await vote(p, p === imp ? other.name : imp.name);
  await waitVoted(bia, 4, 4); // o ajudante lê a frase em português

  console.log('\n3. Palpite com HTML e resultado');
  await click(host, '[data-act=reveal]');
  for (const p of all) await p.page.waitForSelector('.screen--guess');
  await clean(all, 'hora do palpite');
  await guess(imp, EVIL_GUESS);
  for (const p of all) await p.page.waitForSelector('.screen--reveal [data-verdict]');
  await clean(all, 'resultado', EVIL_GUESS);
  await clean(all, 'resultado com o nome', EVIL);

  console.log('\n4. Placar e prêmios');
  await click(host, '[data-act=menu]');
  await click(host, '#dlg [data-ret=score]');
  await host.page.waitForSelector('#dlg[open] [data-score]');
  await clean([host], 'placar e prêmios', EVIL);
  await finish();
} catch (err) {
  await finish(err);
}
