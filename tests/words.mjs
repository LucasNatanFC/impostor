// Confere a lista de palavras: cada tema tem os 4 níveis, com pelo menos 20 palavras em cada,
// sem palavra repetida dentro do mesmo tema e sem espaços sobrando.
import { CATEGORIES, LEVELS, poolFor, ALL, isAdultCat } from '../words.js';
import { pairsFor } from '../pairs.js';

const MIN = 20;
let fails = 0;
const fail = (msg) => {
  fails++;
  console.log(`  ✗ ${msg}`);
};

console.log('\nPalavras por tema e nível');
let total = 0;
for (const c of CATEGORIES) {
  const seen = new Map();
  const counts = [];
  for (const { id } of LEVELS) {
    const list = c.words[id];
    if (!Array.isArray(list)) {
      fail(`${c.label}: falta o nível ${id}`);
      continue;
    }
    if (list.length < MIN) fail(`${c.label} / ${id}: só ${list.length} palavras (mínimo ${MIN})`);
    for (const w of list) {
      if (w !== w.trim() || /\s{2,}/.test(w) || !w) fail(`${c.label} / ${id}: palavra mal escrita "${w}"`);
      const k = w.toLocaleLowerCase('pt-BR');
      if (seen.has(k)) fail(`${c.label}: "${w}" aparece em ${seen.get(k)} e em ${id}`);
      seen.set(k, id);
    }
    counts.push(`${id} ${list.length}`);
    total += list.length;
  }
  console.log(`  ${c.label}: ${counts.join(', ')}`);
}
for (const { id } of LEVELS) console.log(`  Tudo / ${id}: ${poolFor(ALL.id, id).length} palavras diferentes`);
console.log(`  Total: ${total} palavras`);

// Tema +18: fora do "Tudo" e do próprio tema sem a lista de liberados; só entra quando o app libera.
console.log('\nTema +18');
const adult = CATEGORIES.filter((c) => c.adult).map((c) => c.id);
if (!adult.length || !adult.every(isAdultCat)) fail('falta o tema +18');
const BEBIDA = /cerve|chope|vinho|vin[ií]cola|en[oó]log|sommelier|barman|saca-rolhas|caipi|champanh|quentão|ressaca(?! moral)|open bar|happy hour|saideira|esquenta|cachaça|vodka|whisky|oktoberfest|drink|boteco|\bbar\b/i;
for (const { id } of LEVELS) {
  if (poolFor(ALL.id, id).some((w) => adult.includes(w.cat))) fail(`Tudo / ${id}: tema +18 entrou sem liberar`);
  if (pairsFor(ALL.id, id).some((p) => adult.includes(p.cat))) fail(`pares Tudo / ${id}: tema +18 entrou sem liberar`);
  for (const a of adult) {
    if (poolFor(a, id).some((w) => w.cat === a)) fail(`${a} / ${id}: tema +18 escolhido sem liberar`);
    if (pairsFor(a, id).some((p) => p.cat === a)) fail(`pares ${a} / ${id}: tema +18 escolhido sem liberar`);
    if (!poolFor(a, id, [a]).every((w) => w.cat === a)) fail(`${a} / ${id}: liberado não sorteia só dele`);
    if (poolFor(ALL.id, id, ['comida', a]).some((w) => w.cat === a)) fail(`Tudo / ${id}: +18 liberado entrou no Tudo (só escolhido sozinho)`);
    if (pairsFor(ALL.id, id, ['comida', a]).some((p) => p.cat === a)) fail(`pares Tudo / ${id}: +18 liberado entrou no Tudo`);
    if (!pairsFor(a, id, [a]).every((p) => p.cat === a)) fail(`pares ${a} / ${id}: liberado não sorteia só dele`);
  }
  const leak = poolFor(ALL.id, id).filter((w) => BEBIDA.test(w.word)).map((w) => w.word);
  const leakP = pairsFor(ALL.id, id).filter((p) => p.pair.some((x) => BEBIDA.test(x)));
  if (leak.length) fail(`Tudo / ${id}: bebida fora do +18: ${leak.join(', ')}`);
  if (leakP.length) fail(`pares Tudo / ${id}: bebida fora do +18: ${leakP.map((p) => p.pair.join('/')).join(', ')}`);
}
console.log(`  ${adult.join(', ')}: fora do Tudo sem liberar`);
console.log(fails ? `\n${fails} falha(s).` : '\nTudo certo.');
process.exit(fails ? 1 : 0);
