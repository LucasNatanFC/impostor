// A versão do app tem uma fonte só: APP_VERSION em src/services/config.js.
// O Android lê de lá (build.gradle); aqui conferimos que os outros lugares que
// precisam do número (package.json e o projeto do iOS) não ficaram para trás.
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const app = read('src/services/config.js').match(/APP_VERSION = '([^']+)'/)?.[1];

let fails = 0;
function check(ok, msg) {
  if (!ok) fails++;
  console.log(`  ${ok ? '✓' : '✗'} ${msg}`);
}

check(/^\d+\.\d+\.\d+$/.test(app || ''), `APP_VERSION no formato 1.2.3 (${app})`);
const pkg = JSON.parse(read('package.json')).version;
check(pkg === app, `package.json igual a APP_VERSION (${pkg})`);
const ios = [...read('ios/App/App.xcodeproj/project.pbxproj').matchAll(/MARKETING_VERSION = ([^;]+);/g)].map((m) => m[1]);
check(ios.length > 0 && ios.every((v) => v === app), `iOS MARKETING_VERSION igual a APP_VERSION (${ios.join(', ')})`);
check(read('android/app/build.gradle').includes("APP_VERSION = '([^']+)'"), 'Android lê APP_VERSION do config.js');

console.log(fails ? `\n${fails} falha(s).` : '\nTudo certo.');
process.exit(fails ? 1 : 0);
