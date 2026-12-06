// Gera os ícones do app (PNG) desenhando post-its no Chrome.
//   node tools/make-icons.mjs   (precisa do Chrome; ou defina CHROME_PATH)
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CHROME = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => existsSync(p));

const font = `data:font/woff2;base64,${readFileSync(`${ROOT}fonts/shantell-sans.woff2`).toString('base64')}`;

// Ícone: a mesma cena da tela inicial. Na mesa escura, dois post-its amarelos (a palavra de
// todo mundo) e, na frente, um rosa com "?" (o impostor). No favicon pequeno fica só o rosa.
// note: tamanho do post-it em relação ao ícone; radius: canto do fundo (0 = quadrado)
const C = {
  mesa: '#1b1823', luz: '#2e2840', amarelo: '#ffe07a', rosa: '#ffb7cf', vermelho: '#a31c15',
};
function html({ note = 0.46, radius = 0.22, stack = true } = {}) {
  const n = note * 100;
  const postit = (color) => `
    background: linear-gradient(180deg, rgba(0,0,0,.075) 0 ${n * 0.15}vw, transparent ${n * 0.15}vw), ${color};
    border-radius: 0.5vw 0.5vw ${n * 0.2}vw 0.5vw / 0.5vw 0.5vw ${n * 0.13}vw 0.5vw;
    box-shadow: 0 ${n * 0.05}vw ${n * 0.09}vw rgba(0,0,0,.45), inset -${n * 0.04}vw -${n * 0.04}vw ${n * 0.06}vw -${n * 0.05}vw rgba(0,0,0,.35);`;
  return `<!doctype html><html><head><style>
  @font-face { font-family: Shantell; src: url(${font}); font-weight: 300 800; }
  html, body { margin: 0; width: 100vw; height: 100vh; background: transparent; overflow: hidden; }
  .bg { position: absolute; inset: 0; border-radius: ${radius * 100}vw;
    background: radial-gradient(120% 85% at 50% 0%, ${C.luz}, ${C.mesa} 72%); }
  .note { position: absolute; left: 50%; top: 50%; width: ${n}vw; height: ${n}vw; }
  .a { ${postit(C.amarelo)} transform: translate(-96%, -46%) rotate(-14deg); }
  .b { ${postit(C.amarelo)} transform: translate(-50%, -66%) rotate(-3deg); }
  .front { ${postit(C.rosa)} display: grid; place-items: center;
    transform: translate(${stack ? '-14%, -36%' : '-50%, -50%'}) rotate(${stack ? 10 : 7}deg); }
  .q { font: 800 ${n * 0.9}vw/1 Shantell; font-variation-settings: 'INFM' 100, 'BNCE' 30; color: ${C.vermelho};
    transform: translate(0.02em, 0.06em) rotate(5deg); }
  </style></head><body><div class="bg"></div>
  ${stack ? '<div class="note a"></div><div class="note b"></div>' : ''}<div class="note front"><span class="q">?</span></div></body></html>`;
}

// Imagem do convite (aparece quando o link é mandado no WhatsApp e afins): a tela inicial deitada.
const atk = `data:font/woff2;base64,${readFileSync(`${ROOT}fonts/atkinson-hyperlegible-next.woff2`).toString('base64')}`;
function shareHtml() {
  const card = (cls, text, i) => `<div class="deal ${cls}" style="--i:${i}">${text}</div>`;
  return `<!doctype html><html><head><style>
  @font-face { font-family: Shantell; src: url(${font}); font-weight: 300 800; }
  @font-face { font-family: Atkinson; src: url(${atk}); font-weight: 200 800; }
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  /* tudo no centro: alguns apps cortam a prévia num quadrado */
  body { background: radial-gradient(90% 90% at 50% 0%, ${C.luz}, ${C.mesa} 70%); color: #f4efe6;
    display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
  h1 { margin: 0; white-space: nowrap; font: 700 116px/1 Shantell; font-variation-settings: 'INFM' 100, 'BNCE' 70; letter-spacing: -1px; }
  h1 span { display: inline-block; color: #ff7a6b; transform: rotate(12deg) translateY(-6px); margin-left: 4px; }
  p { margin: 6px 0 0; font: 700 40px/1.2 Atkinson; }
  .deck { position: relative; width: 600px; height: 236px; margin-top: 4px; }
  .deal { position: absolute; top: 40px; left: calc(50% - 75px); width: 150px; height: 150px; display: grid; place-items: center;
    padding-top: 14px; box-sizing: border-box; font: 700 28px/1 Shantell; font-variation-settings: 'INFM' 100, 'BNCE' 50; color: #1f2b6e;
    border-radius: 4px 4px 24px 4px / 4px 4px 15px 4px;
    background: linear-gradient(180deg, rgba(0,0,0,.075) 0 18px, transparent 18px), ${C.amarelo};
    box-shadow: 0 14px 22px rgba(0,0,0,.45), inset -12px -12px 18px -16px rgba(0,0,0,.4); }
  .deal:nth-child(1) { transform: translate(-178px, 16px) rotate(-13deg); }
  .deal:nth-child(2) { transform: translate(-60px, 0) rotate(-4deg); }
  .deal:nth-child(3) { transform: translate(60px, -12px) rotate(6deg); background: linear-gradient(180deg, rgba(0,0,0,.075) 0 18px, transparent 18px), ${C.rosa};
    color: ${C.vermelho}; font-size: 84px; z-index: 1; padding-top: 8px; }
  .deal:nth-child(4) { transform: translate(178px, 18px) rotate(14deg); }
  </style></head><body>
  <h1>Impostor<span>?</span></h1>
  <div class="deck">${card('', 'Pizza', 0)}${card('', 'Pizza', 1)}${card('odd', '?', 3)}${card('', 'Pizza', 2)}</div>
  <p>Todo mundo recebe a mesma palavra. Menos&nbsp;um.</p>
  </body></html>`;
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage();

async function render(file, size, opts) {
  await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  await page.setContent(html(opts), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${ROOT}icons/${file}`, omitBackground: true });
}

await render('icon-512.png', 512);
await render('icon-192.png', 192);
await render('icon-maskable-512.png', 512, { note: 0.37, radius: 0 }); // cabe na área segura
await render('apple-touch-icon.png', 180, { radius: 0 });
await render('favicon-32.png', 32, { note: 0.78, radius: 0.2, stack: false });
await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
await page.setContent(shareHtml(), { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: `${ROOT}icons/share.png` });
await browser.close();
console.log('ícones gerados em icons/');
