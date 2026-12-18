// Site público (fora do app): serve só pra convidado entrar numa sala pelo convite.
// Sem convite, nada de criar sala nem jogar num celular só (isso é do app, com o grátis e o Completo).
// O site de verdade é simulado com o endereço migue.test, apontado pra este computador.
import puppeteer from 'puppeteer-core';
import { setup } from './lib.mjs';

const { s, browser, check, phone, click, waitText, createRoom, join, waitCard, finish } = await setup();

const SITE = 'http://migue.test:8080';
const toSite = (url) => url.replace(/^http:\/\/127\.0\.0\.1:8080/, SITE);
let site;

// "Celular" que abre o site público (outro Chrome, com migue.test valendo como https).
async function sitePhone(name, errors) {
  const ctx = await site.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text()}`);
  });
  page.setDefaultTimeout(10000);
  return { name, ctx, page };
}

const hasCreate = (p) => p.page.$('form[data-form=create], [data-act=local], .screen--lobby').then(Boolean);

try {
  site = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || browser.process()?.spawnfile,
    headless: true,
    args: [
      '--no-sandbox', '--disable-dev-shm-usage', '--no-proxy-server', '--lang=pt-BR', '--accept-lang=pt-BR',
      '--host-resolver-rules=MAP migue.test 127.0.0.1',
      `--unsafely-treat-insecure-origin-as-secure=${SITE}`,
    ],
  });
  const errors = [];

  console.log('\n1. Site sem convite');
  const solto = await sitePhone('Solto', errors);
  await solto.page.goto(toSite(s.appUrl));
  await solto.page.waitForSelector('.screen--site');
  check(!(await hasCreate(solto)), 'sem convite, o site não deixa criar sala nem jogar num celular só');
  const txt = await solto.page.$eval('#app', (el) => el.innerText);
  check(/O Migué é um app/.test(txt) && /QR code/.test(txt), 'explica que o jogo é no app e como entrar na sala de alguém');
  await click(solto, '[data-act=rules]');
  check(await solto.page.$('#dlg[open]').then(Boolean), '"Como jogar" ainda abre no site');

  console.log('\n2. Partida salva de antes não volta no site');
  await solto.page.evaluate(() => {
    localStorage.setItem('impostor:celular-so', JSON.stringify({ kind: 'local', players: [{ id: 'a', name: 'A' }], round: { phase: 'playing' }, touched: Date.now() }));
    localStorage.setItem('impostor:anfitriao', JSON.stringify({ room: 'abcdefgh1234', created: Date.now() }));
  });
  await solto.page.reload();
  await solto.page.waitForSelector('.screen--site');
  check(!(await hasCreate(solto)), 'nem sala de anfitrião nem partida num celular só voltam pelo site');

  console.log('\n3. Convidado entra pelo convite no site');
  const host = await phone('Lucas');
  const invite = await createRoom(host);
  check(!!invite, 'no localhost (computador de quem desenvolve) a sala ainda é criada pelo navegador');
  const ana = await sitePhone('Ana', errors);
  await join(ana, toSite(invite));
  check(true, 'convidado do site entra na sala pelo QR');
  const bia = await phone('Bia');
  await join(bia, invite);
  await waitText(host, '.screen--lobby .count', '3');
  await click(host, '[data-act=start]');
  const card = await waitCard(ana, 1);
  check(!!card, 'convidado do site recebe a carta da rodada');

  console.log('\n4. Convite quebrado leva pro convite do app, não pro jogo');
  const caio = await sitePhone('Caio', errors);
  await caio.page.goto(`${toSite(s.appUrl)}#r=curto&k=x`);
  await caio.page.waitForSelector('[data-act=leave]');
  await click(caio, '[data-act=leave]');
  await caio.page.waitForSelector('.screen--site');
  check(!(await hasCreate(caio)), '"Ir pro início" no site mostra o convite do app, sem criar sala');

  check(errors.length === 0, `sem erros de JavaScript no site${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await site.close();
  await finish();
} catch (err) {
  await site?.close().catch(() => {});
  await finish(err);
}
