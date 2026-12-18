// Confere a lista de palavras: cada tema tem os 4 níveis, com pelo menos 20 palavras em cada,
// sem palavra repetida dentro do mesmo tema e sem espaços sobrando.
import { CATEGORIES, LEVELS, poolFor, ALL, isAdultCat } from '../src/game/words.js';
import { pairsFor } from '../src/game/pairs.js';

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

// Palavras +18 (bebida): nunca são um tema na tela; só entram dentro do Festa, escolhido sozinho,
// quando o app libera (Play 18+, sala toda 18+ e Completo). Fora do "Tudo" sempre.
console.log('\nPalavras +18 dentro do Festa');
const adult = CATEGORIES.filter((c) => c.adult);
if (!adult.length || !adult.every((c) => isAdultCat(c.id))) fail('faltam as palavras +18');
if (!adult.every((c) => c.mergeInto === 'festa')) fail('palavras +18 fora do Festa');
const ids = adult.map((c) => c.id);
const BEBIDA = /cerve|chope|vinho|vin[ií]cola|en[oó]log|sommelier|barman|saca-rolhas|caipi|champanh|quentão|ressaca(?! moral)|open bar|happy hour|saideira|esquenta|cachaça|vodka|whisky|oktoberfest|drink|boteco|\bbar\b/i;
for (const { id } of LEVELS) {
  // Só as palavras que existem apenas na lista +18 (Fermentação também está em Comida, por exemplo).
  const safeWords = new Set(CATEGORIES.filter((c) => !c.adult).flatMap((c) => c.words[id]));
  const adultWords = new Set(adult.flatMap((c) => c.words[id]).filter((w) => !safeWords.has(w)));
  const has = (pool) => pool.some((w) => adultWords.has(w.word));
  const hasP = (pool) => pool.some((p) => p.pair.some((x) => BEBIDA.test(x)));
  // Sem liberar: nem no Tudo, nem no Festa, nem pelo id antigo.
  for (const [name, pool] of [['Tudo', poolFor(ALL.id, id)], ['Festa', poolFor('festa', id)], ['Festa grátis', poolFor('festa', id, ['festa'])], ['id antigo', poolFor(ids[0], id)]]) {
    if (has(pool)) fail(`${name} / ${id}: palavra +18 sem liberar`);
  }
  for (const [name, pool] of [['Tudo', pairsFor(ALL.id, id)], ['Festa', pairsFor('festa', id)], ['Festa grátis', pairsFor('festa', id, ['festa'])], ['id antigo', pairsFor(ids[0], id)]]) {
    if (hasP(pool)) fail(`pares ${name} / ${id}: bebida sem liberar`);
  }
  // Liberado: entra no Festa, com o id do Festa (a carta nunca mostra +18), e nunca no Tudo.
  const open = poolFor('festa', id, ['festa', ...ids]);
  if (!open.every((w) => w.cat === 'festa')) fail(`Festa / ${id}: palavra liberada saiu com outro tema`);
  if (![...adultWords].every((w) => open.some((x) => x.word === w))) fail(`Festa / ${id}: liberado sem todas as palavras +18`);
  if (has(poolFor(ALL.id, id, ['comida', 'festa', ...ids]))) fail(`Tudo / ${id}: +18 liberado entrou no Tudo`);
  if (!pairsFor('festa', id, ['festa', ...ids]).every((p) => p.cat === 'festa')) fail(`pares Festa / ${id}: par liberado saiu com outro tema`);
  if (hasP(pairsFor(ALL.id, id, ['comida', 'festa', ...ids]))) fail(`pares Tudo / ${id}: +18 liberado entrou no Tudo`);
  const leak = poolFor(ALL.id, id).filter((w) => BEBIDA.test(w.word)).map((w) => w.word);
  if (leak.length) fail(`Tudo / ${id}: bebida fora do +18: ${leak.join(', ')}`);
  const leakF = poolFor('festa', id).filter((w) => BEBIDA.test(w.word)).map((w) => w.word);
  if (leakF.length) fail(`Festa / ${id}: bebida no Festa de todos: ${leakF.join(', ')}`);
}
console.log('  só dentro do Festa e só quando o app libera');
console.log(fails ? `\n${fails} falha(s).` : '\nTudo certo.');
process.exit(fails ? 1 : 0);
