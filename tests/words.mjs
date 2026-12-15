// Confere a lista de palavras: cada tema tem os 4 níveis, com pelo menos 20 palavras em cada,
// sem palavra repetida dentro do mesmo tema e sem espaços sobrando.
import { CATEGORIES, LEVELS, GROUPS, poolFor, ALL, isAdultCat, chosenCats, catSetting, selOf } from '../words.js';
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

// Palavra em dois temas: o sorteio guarda só a primeira e a dica mostraria o tema errado.
// (As listas +18 ficam de fora: elas entram dentro do Festa e podem repetir palavra de lá.)
console.log('\nPalavras repetidas entre temas');
const owner = new Map();
for (const c of CATEGORIES.filter((x) => !x.adult)) {
  for (const { id } of LEVELS) {
    for (const w of c.words[id] || []) {
      const k = w.toLocaleLowerCase('pt-BR');
      if (owner.has(k) && owner.get(k) !== c.label) fail(`"${w}" está em ${owner.get(k)} e em ${c.label}`);
      owner.set(k, c.label);
    }
  }
}
console.log(`  ${owner.size} palavras, cada uma num tema só`);

// Tela de temas: todo tema da tela aparece em um grupo, uma vez; as listas +18 nunca aparecem.
console.log('\nGrupos da tela de temas');
const grouped = GROUPS.flatMap((g) => g.cats);
for (const c of CATEGORIES.filter((x) => !x.adult)) if (grouped.filter((id) => id === c.id).length !== 1) fail(`${c.label} não está em exatamente um grupo`);
for (const id of grouped) if (!CATEGORIES.some((c) => c.id === id && !c.adult)) fail(`grupo com tema que não existe ou +18: ${id}`);
console.log(`  ${GROUPS.map((g) => `${g.label} ${g.cats.length}`).join(', ')}`);

// Palavras +18 (bebida): nunca são um tema na tela; só entram dentro do Festa, escolhido sozinho,
// quando o app libera (Play 18+, sala toda 18+ e Completo). Fora do "Tudo" sempre.
const adult = CATEGORIES.filter((c) => c.adult);
const ids = adult.map((c) => c.id);

// Vários temas: sorteia só dos escolhidos; bebida nunca entra numa mistura, nem com Festa e liberado.
console.log('\nVários temas');
const two = poolFor(['comida', 'animais'], 'facil');
if (!two.length || !two.every((w) => w.cat === 'comida' || w.cat === 'animais')) fail('dois temas: sorteia de fora deles');
if (new Set(two.map((w) => w.cat)).size !== 2) fail('dois temas: só um entrou');
for (const a of ids) {
  if (chosenCats(['comida', a])?.includes(a)) fail('lista +18 apareceu como tema escolhido');
  if (chosenCats([a])?.join() !== 'festa') fail('id antigo +18 sozinho deveria virar Festa');
  if (catSetting([a]).cat !== 'festa' || catSetting([a]).cats) fail('id antigo +18 deveria virar o tema Festa');
  const mix = poolFor(['comida', 'festa'], 'facil', ['comida', 'festa', a]);
  const only = new Set(adult.flatMap((c) => c.words.facil)); for (const c of CATEGORIES.filter((x) => !x.adult)) for (const w of c.words.facil) only.delete(w);
  if (mix.some((w) => only.has(w.word))) fail('bebida entrou numa mistura de temas');
  if (pairsFor(['comida', 'festa'], 'facil', ['comida', 'festa', a]).some((p) => p.cat !== 'comida' && p.cat !== 'festa')) fail('pares da mistura com tema de fora');
}
if (chosenCats('nao-existe') !== null || chosenCats([]) !== null || chosenCats(ALL.id) !== null) fail('escolha vazia ou estranha deveria virar todos');
const cs = catSetting(['comida', 'animais', 'comida']);
if (cs.cat !== ALL.id || cs.cats?.join() !== 'comida,animais') fail(`lista com repetição: ${JSON.stringify(cs)}`);
if (selOf({ cat: 'comida', cats: null }) !== 'comida' || selOf({ cat: ALL.id, cats: ['a', 'b'] }).length !== 2) fail('selOf lê errado os ajustes');
console.log('  lista de temas, id antigo +18 e versão antiga (cat) conferidos');

console.log('\nPalavras +18 dentro do Festa');
if (!adult.length || !adult.every((c) => isAdultCat(c.id))) fail('faltam as palavras +18');
if (!adult.every((c) => c.mergeInto === 'festa')) fail('palavras +18 fora do Festa');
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
