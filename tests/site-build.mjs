// Site do convite (tools/build-site.mjs): o que vai pro Firebase Hosting.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

let fails = 0;
const check = (c, m) => { console.log(`  ${c ? '✓' : '✗'} ${m}`); if (!c) fails++; };
const root = fileURLToPath(new URL('..', import.meta.url));
const out = `${root}site-dist/`;

execFileSync(process.execPath, [`${root}tools/build-site.mjs`], { stdio: 'ignore' });
console.log('Site do convite');
check(existsSync(`${out}index.html`) && existsSync(`${out}src/main.js`) && existsSync(`${out}sw.js`), 'página do jogo pro convidado');
check(existsSync(`${out}privacidade.html`) && existsSync(`${out}privacy.html`), 'política de privacidade no mesmo endereço, em português e inglês');
check(existsSync(`${out}.well-known/assetlinks.json`) && existsSync(`${out}.well-known/apple-app-site-association`), 'App Links e Universal Links na raiz do domínio');
const nat = readFileSync(`${out}src/services/native.js`, 'utf8');
check(/^const DEV_HOSTS = new Set\(\);/m.test(nat) && !/'localhost'/.test(nat), 'no site publicado, só convidado até no localhost');
check(/'localhost'/.test(readFileSync(`${root}src/services/native.js`, 'utf8')), 'o repositório segue completo no localhost (testes)');
const { readdirSync } = await import('node:fs');
const missing = [];
// Todo módulo de src/ (menos as bibliotecas de terceiros): todo import relativo precisa existir na cópia.
const jsFiles = readdirSync(out, { recursive: true }).filter((n) => n.endsWith('.js') && n.startsWith('src/') && !n.startsWith('src/vendor/'));
check(jsFiles.includes('src/main.js') && jsFiles.some((n) => n.startsWith('src/app/')), 'o código de src/ vai junto pro site');
for (const f of jsFiles) {
  const src = readFileSync(`${out}${f}`, 'utf8');
  for (const m of src.matchAll(/(?:import\s[^'"]*?from\s*|import\s*\(\s*)['"](\.\.?\/[^'"]+)['"]/g)) {
    if (!existsSync(new URL(m[1], `file://${out}${f}`))) missing.push(`${f} -> ${m[1]}`);
  }
}
check(missing.length === 0, `todo módulo importado está no site${missing.length ? `: ${missing.join(', ')}` : ''}`);
const fb = JSON.parse(readFileSync(`${root}firebase.json`, 'utf8'));
check(fb.hosting.public === 'site-dist' && !fb.hosting.ignore.some((g) => g.includes('/.*')), 'Firebase publica site-dist/ sem ignorar o .well-known');
check(JSON.parse(readFileSync(`${root}.firebaserc`, 'utf8')).projects.default === 'migue-impostor', 'projeto Firebase migue-impostor');

console.log(fails ? `\n${fails} falha(s).` : '\nTudo certo.');
process.exit(fails ? 1 : 0);
