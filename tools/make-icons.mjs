// Gera os ícones do app (PNG) desenhando post-its no Chrome.
//   node tools/make-icons.mjs   (precisa do Chrome; ou defina CHROME_PATH)
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CHROME = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => existsSync(p));

const font = `data:font/woff2;base64,${readFileSync(`${ROOT}fonts/shantell-sans.woff2`).toString('base64')}`;

// Ícone: mesa escura com dois post-its — um amarelo (a palavra de todo mundo) e, na frente,
// um rosa com "?" (o impostor). No favicon fica só o rosa.
// note: tamanho do post-it em relação ao ícone; radius: canto do fundo (0 = quadrado)
function html({ note = 0.5, radius = 0.22, stack = true } = {}) {
  const n = note * 100;
  const postit = (color) => `
    background: linear-gradient(180deg, rgba(0,0,0,.08) 0 ${n * 0.16}vw, transparent ${n * 0.16}vw), ${color};
    border-radius: 0.6vw 0.6vw ${n * 0.2}vw 0.6vw / 0.6vw 0.6vw ${n * 0.13}vw 0.6vw;
    box-shadow: 0 2.4vw 4vw rgba(0,0,0,.42), inset -2vw -2vw 3vw -2.6vw rgba(0,0,0,.35);`;
  return `<!doctype html><html><head><style>
  @font-face { font-family: Shantell; src: url(${font}); font-weight: 300 800; }
  html, body { margin: 0; width: 100vw; height: 100vh; background: transparent; overflow: hidden; }
  .bg { position: absolute; inset: 0; border-radius: ${radius * 100}vw;
    background: radial-gradient(110% 80% at 50% 0%, #2c2639, #1b1823 70%); }
  .note { position: absolute; left: 50%; top: 50%; width: ${n}vw; height: ${n}vw; }
  .back { ${postit('#ffe07a')} transform: translate(-72%, -60%) rotate(-11deg); }
  .front { ${postit('#ffb7cf')} transform: translate(${stack ? '-30%, -38%' : '-50%, -50%'}) rotate(8deg);
    display: grid; place-items: center; }
  .q { font: 800 ${n * 0.92}vw/1 Shantell; font-variation-settings: 'INFM' 100, 'BNCE' 30; color: #b3221a;
    transform: translate(0.03em, 0.04em) rotate(6deg); }
  </style></head><body><div class="bg"></div>
  ${stack ? '<div class="note back"></div>' : ''}<div class="note front"><span class="q">?</span></div></body></html>`;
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
await render('icon-maskable-512.png', 512, { note: 0.4, radius: 0 }); // cabe na área segura
await render('apple-touch-icon.png', 180, { radius: 0 });
await render('favicon-32.png', 32, { note: 0.78, radius: 0.2, stack: false });
await browser.close();
console.log('ícones gerados em icons/');
