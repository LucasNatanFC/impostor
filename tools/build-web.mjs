// Junta os arquivos do site em www/, a pasta que o Capacitor coloca dentro do app.
// Uso: node tools/build-web.mjs   (o npm run cap:sync já chama)
// O site no GitHub Pages continua servido da raiz do repositório, sem build.
import { cpSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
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
