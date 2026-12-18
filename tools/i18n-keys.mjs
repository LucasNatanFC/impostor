// Lista as frases passadas para t() no código (a chave é a frase em português).
// Usado por tests/i18n.mjs; rode sozinho para ver as que faltam no inglês:
//   node tools/i18n-keys.mjs --faltando
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function files(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === 'vendor' || f === 'content' ? [] : files(p);
    return p.endsWith('.js') ? [p] : [];
  });
}

// Lê o primeiro argumento de cada t(...): as strings dele (incluindo as duas de um ternário).
// Devolve também as chamadas cujo primeiro argumento não tem string fixa.
export function scan() {
  const keys = new Map(); // chave → primeiro arquivo
  const dynamic = [];
  for (const file of files(join(root, 'src'))) {
    if (file.includes(`${join('src', 'i18n')}`)) continue;
    const src = readFileSync(file, 'utf8');
    const re = /(?<![\w.$])t\(/g;
    let m;
    while ((m = re.exec(src))) {
      let i = m.index + 2;
      let depth = 0;
      let arg = '';
      const found = [];
      for (; i < src.length; i++) {
        const c = src[i];
        if (c === "'" || c === '"' || c === '`') {
          let j = i + 1;
          let s = '';
          while (src[j] !== c) {
            if (src[j] === '\\') { s += src[j + 1]; j += 2; } else s += src[j++];
          }
          if (c === '`' && s.includes('${')) dynamic.push(`${file}: ${s.slice(0, 60)}`);
          else found.push(s);
          arg += 'S';
          i = j;
          continue;
        }
        if (c === '(' || c === '{' || c === '[') depth++;
        if (c === ')' || c === '}' || c === ']') { if (depth === 0) break; depth--; }
        if (c === ',' && depth === 0) break;
        arg += c;
      }
      if (!found.length) dynamic.push(`${file.replace(root, '')}: t(${arg.trim().slice(0, 50)}`);
      for (const k of found) if (!keys.has(k)) keys.set(k, file.replace(`${root}/`, ''));
    }
  }
  return { keys, dynamic };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { keys, dynamic } = scan();
  const { default: EN } = await import('../src/i18n/en.js');
  const list = process.argv.includes('--faltando') ? [...keys].filter(([k]) => !(k in EN)) : [...keys];
  for (const [k, f] of list) console.log(`${f}\t${k}`);
  console.error(`${list.length} frases${dynamic.length ? `; sem frase fixa: ${dynamic.join(' | ')}` : ''}`);
}
