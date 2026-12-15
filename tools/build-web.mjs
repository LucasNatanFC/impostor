// Junta os arquivos do site em www/, a pasta que o Capacitor coloca dentro do app.
// Uso: node tools/build-web.mjs   (o npm run cap:sync já chama)
// Pacote da loja: MIGUE_LOJA=1 node tools/build-web.mjs troca, só na cópia de www/config.js,
// os anúncios de teste pelos blocos reais do AdMob (testing: false). O config.js do repositório
// e o APK de teste continuam com anúncios de teste.
// O site no GitHub Pages continua servido da raiz do repositório, sem build.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'www');

// Só o que o jogo carrega. O service worker fica de fora: no app os arquivos já estão no celular.
const FILES = ['index.html', 'styles.css', 'manifest.webmanifest'];
const DIRS = ['fonts', 'icons', 'vendor'];
const SKIP = new Set(['sw.js']);

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const f of readdirSync(root)) {
  if (f.endsWith('.js') && !SKIP.has(f) && statSync(join(root, f)).isFile()) FILES.push(f);
}
for (const f of FILES) cpSync(join(root, f), join(out, f));
for (const d of DIRS) cpSync(join(root, d), join(out, d), { recursive: true });
console.log(`www/ pronta: ${FILES.length} arquivos e ${DIRS.join(', ')}.`);

if (process.env.MIGUE_LOJA === '1') {
  const cfg = join(out, 'config.js');
  const src = readFileSync(cfg, 'utf8');
  const marks = src.match(/^ {4}testing: true,$/gm) || [];
  if (marks.length !== 1) {
    console.error(`Pacote da loja: esperava 1 linha "testing: true," em config.js e achei ${marks.length}.`);
    process.exit(1);
  }
  writeFileSync(cfg, src.replace(/^ {4}testing: true,$/m, '    testing: false, // pacote da loja: blocos reais do AdMob'));
  console.log('Pacote da loja: anúncios reais do AdMob (testing: false) em www/config.js.');
}
