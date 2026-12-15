// Monta em site-dist/ o site do convite publicado no Firebase Hosting (migue-impostor.web.app).
// Uso: node tools/build-site.mjs   (o workflow site.yml chama antes de publicar)
//
// O site serve só pra convidado entrar numa sala pelo convite e pra política de privacidade.
// Criar sala e jogar num celular só ficam no app. Nesta cópia, o modo "só convidado" vale em
// qualquer endereço, até no localhost (o repositório segue completo no localhost, pros testes).
// Os arquivos de .well-known (App Links e Universal Links) ficam na raiz do domínio.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'site-dist');

const FILES = ['index.html', 'styles.css', 'manifest.webmanifest', 'privacidade.html'];
const DIRS = ['fonts', 'icons', 'vendor'];

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const f of readdirSync(root)) {
  if (f.endsWith('.js') && statSync(join(root, f)).isFile()) FILES.push(f); // inclui o sw.js
}
for (const f of FILES) cpSync(join(root, f), join(out, f));
for (const d of DIRS) cpSync(join(root, d), join(out, d), { recursive: true });
mkdirSync(join(out, '.well-known'));
for (const f of ['assetlinks.json', 'apple-app-site-association']) cpSync(join(root, 'well-known', f), join(out, '.well-known', f));

// Só convidado em qualquer endereço desta cópia.
const nat = join(out, 'native.js');
const src = readFileSync(nat, 'utf8');
const line = /^const DEV_HOSTS = new Set\(\[.*\]\);$/m;
if ((src.match(new RegExp(line, 'gm')) || []).length !== 1) {
  console.error('Site: esperava 1 linha "const DEV_HOSTS = new Set([...]);" em native.js.');
  process.exit(1);
}
writeFileSync(nat, src.replace(line, 'const DEV_HOSTS = new Set(); // site publicado: só convidado em qualquer endereço'));
console.log(`site-dist/ pronta: ${FILES.length} arquivos, ${DIRS.join(', ')} e .well-known (só convidado).`);
