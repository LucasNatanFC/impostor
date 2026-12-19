// Confere o inglês: toda frase do código tem tradução, as traduções mantêm {marcadores}, HTML
// e espaços, e as listas de palavras em inglês têm os mesmos temas e níveis das em português.
import { readFileSync, existsSync } from 'node:fs';
import { scan } from '../tools/i18n-keys.mjs';
import EN from '../src/i18n/en.js';
import { t, joinList, langOf, deviceLang, getLang } from '../src/i18n/index.js';
import { LEVELS, CATEGORIES, levelsFor, categoriesFor, poolFor, labelFor, ALL } from '../src/game/words.js';
import { PAIRS, pairsByLang, pairsFor } from '../src/game/pairs.js';
import { normalize, joinNames, guessMatches } from '../src/game/rules.js';

let fails = 0;
let oks = 0;
function check(ok, msg) {
  if (ok) oks++;
  else { fails++; console.log(`  ✗ ${msg}`); }
}

console.log('\nFrases das telas');
const { keys, dynamic } = scan();
const missing = [...keys.keys()].filter((k) => !(k in EN));
check(!missing.length, `frases sem inglês: ${missing.slice(0, 5).join(' | ')}`);
const extra = Object.keys(EN).filter((k) => !keys.has(k) && k !== 'e');
check(!extra.length, `traduções que o código não usa mais: ${extra.slice(0, 5).join(' | ')}`);
check(!dynamic.length, `t() sem frase fixa (o teste não consegue conferir): ${dynamic.join(' | ')}`);
const marks = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
const tags = (s) => (s.match(/<\/?\w+|&\w+;/g) || []).join();
for (const [k, v] of Object.entries(EN)) {
  check(typeof v === 'string' && v.length > 0, `tradução vazia: ${k}`);
  check(marks(k) === marks(v), `marcadores diferentes: ${k}`);
  check(tags(k) === tags(v), `HTML diferente: ${k}`);
  check(k.startsWith(' ') === v.startsWith(' ') && k.endsWith(' ') === v.endsWith(' '), `espaço no começo/fim diferente: "${k}"`);
}
console.log(`  ${keys.size} frases, todas com inglês`);

console.log('\nTroca de idioma');
check(getLang() === 'pt', 'sem navegador, começa em português');
check(t('Criar sala') === 'Criar sala' && t('Criar sala', undefined, 'en') === 'Create room', 't() devolve a frase no idioma pedido');
check(t('Rodada {n}', { n: 3 }, 'en') === 'Round 3', 't() troca os marcadores');
check(t('frase que não existe', undefined, 'en') === 'frase que não existe', 'frase sem tradução aparece em português');
check(joinList(['Ana', 'Bia', 'Caio']) === 'Ana, Bia e Caio' && joinList(['Ana', 'Bia'], 'en') === 'Ana and Bia', 'lista de nomes com "e" e "and"');
check(joinNames(['Ana', 'Bia']) === 'Ana e Bia', 'joinNames das regras segue o idioma da tela');
check(langOf('en') === 'en' && langOf('fr') === 'pt' && langOf(undefined) === 'pt', 'idioma desconhecido vira português');
const nav = (languages) => deviceLang({ languages, language: languages[0] });
check(nav(['pt-BR']) === 'pt' && nav(['pt-PT', 'en']) === 'pt', 'celular em português abre em português');
check(nav(['en-US']) === 'en' && nav(['es-ES', 'pt-BR']) === 'en', 'celular em outro idioma abre em inglês');

console.log('\nPalavras em inglês');
const enCats = categoriesFor('en');
check(levelsFor('en').map((l) => l.id).join() === LEVELS.map((l) => l.id).join(), 'mesmos níveis do português');
check(enCats.map((c) => c.id).join() === CATEGORIES.map((c) => c.id).join(), 'mesmos temas do português, na mesma ordem');
for (const c of enCats) {
  const pt = CATEGORIES.find((x) => x.id === c.id);
  check(!!c.adult === !!pt?.adult && c.mergeInto === pt?.mergeInto, `${c.id}: +18 igual ao português`);
  const seen = new Set();
  for (const { id } of LEVELS) {
    const list = c.words[id] || [];
    check(list.length >= 20, `${c.label} / ${id}: só ${list.length} palavras (mínimo 20)`);
    for (const w of list) {
      check(w === w.trim() && !/\s{2,}/.test(w) && !!w, `${c.label} / ${id}: palavra mal escrita "${w}"`);
      const k = w.toLowerCase();
      check(!seen.has(k), `${c.label}: "${w}" repetida`);
      seen.add(k);
    }
    const pairs = pairsByLang('en')[c.id]?.[id] || [];
    check(pairs.length >= 12, `${c.label} / ${id}: só ${pairs.length} pares (mínimo 12)`);
    const ps = new Set();
    for (const p of pairs) {
      check(p.length === 2 && p.every((x) => x && x === x.trim()), `${c.label} / ${id}: par mal escrito ${JSON.stringify(p)}`);
      check(!guessMatches(p[0], p[1]), `${c.label} / ${id}: par que o palpite aceita como a mesma palavra ${p.join(' / ')}`);
      const k = p.map(normalize).sort().join('|');
      check(!ps.has(k), `${c.label} / ${id}: par repetido ${p.join(' / ')}`);
      ps.add(k);
    }
  }
}
check(Object.keys(pairsByLang('en')).sort().join() === Object.keys(PAIRS).sort().join(), 'pares com os mesmos temas do português');

// Bebida só nas listas +18, como em português.
const DRINK = /beer|wine|cocktail|vodka|whiske?y|tequila|champagne|liquor|\bbar\b|\bpub\b|hangover|brew|\bkeg\b|booze|sommelier|bartender|drunk|\bgin\b|\brum\b|\bshots?\b(?! put)/i;
for (const { id } of LEVELS) {
  const leak = poolFor(ALL.id, id, null, 'en').filter((w) => DRINK.test(w.word)).map((w) => w.word);
  check(!leak.length, `Everything / ${id}: bebida fora do +18: ${leak.join(', ')}`);
  const leakP = pairsFor(ALL.id, id, null, 'en').filter((p) => p.pair.some((x) => DRINK.test(x)));
  check(!leakP.length, `pares Everything / ${id}: bebida fora do +18`);
  const party = poolFor('festa', id, ['festa'], 'en');
  check(!party.some((w) => DRINK.test(w.word)), `Party / ${id}: bebida sem liberar`);
  const open = poolFor('festa', id, ['festa', 'festa18'], 'en');
  check(open.some((w) => DRINK.test(w.word)) && open.every((w) => w.cat === 'festa'), `Party / ${id}: liberado traz as palavras +18 com o tema Party`);
}

console.log('\nIdioma da sala');
const ptWords = new Set(CATEGORIES.flatMap((c) => Object.values(c.words).flat()));
const enPool = poolFor(ALL.id, 'facil', null, 'en');
check(enPool.length > 100 && enPool.filter((w) => ptWords.has(w.word)).length < enPool.length / 4, 'sorteio em inglês usa a lista em inglês');
check(poolFor(ALL.id, 'facil').some((w) => w.word === 'Coxinha'), 'sem idioma, o sorteio continua em português');
check(labelFor('comida', 'en') === 'Food' && labelFor('comida') === 'Comida' && labelFor(ALL.id, 'en') === 'Everything', 'nome do tema (a dica do impostor) no idioma da sala');
check(pairsFor('animais', 'facil', null, 'en').every((p) => p.cat === 'animais'), 'pares em inglês saem com o id do tema');

console.log('\nLoja e privacidade');
const store = (f) => readFileSync(new URL(`../fastlane/metadata/${f}`, import.meta.url), 'utf8').trim();
const LIMITS = {
  'android/en-US/title.txt': 30, 'android/en-US/short_description.txt': 80, 'android/en-US/full_description.txt': 4000,
  'en-US/name.txt': 30, 'en-US/subtitle.txt': 30, 'en-US/promotional_text.txt': 170, 'en-US/description.txt': 4000, 'en-US/release_notes.txt': 4000,
};
for (const [f, max] of Object.entries(LIMITS)) {
  const pt = f.replace('en-US', 'pt-BR');
  const len = [...store(f)].length;
  check(len > 0 && len <= max, `loja ${f}: ${len} caracteres (máximo ${max})`);
  check(existsSync(new URL(`../fastlane/metadata/${pt}`, import.meta.url)), `loja ${f}: existe também em português`);
}
check(Buffer.byteLength(store('en-US/keywords.txt')) <= 100, 'palavras-chave da App Store com até 100 bytes');
check(store('en-US/privacy_url.txt').endsWith('/privacy.html'), 'loja em inglês aponta pra privacidade em inglês');
const priv = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
check(priv('privacy.html').includes('href="privacidade.html"') && priv('privacidade.html').includes('href="privacy.html"'), 'as duas páginas de privacidade apontam uma pra outra');
const h2 = (f) => (priv(f).match(/<h2>/g) || []).length;
check(h2('privacy.html') === h2('privacidade.html'), 'privacidade em inglês com as mesmas seções do português');
const mails = (f) => (priv(f).match(/href="(https?:|mailto:)[^"]*"/g) || []).map((x) => x.replace(/\?hl=\w+(-\w+)?/, '')).join();
check(mails('privacy.html') === mails('privacidade.html'), 'privacidade em inglês com os mesmos links e contatos');

console.log(`  ${oks} conferências`);
console.log(fails ? `\n${fails} falha(s).` : '\nTudo certo.');
process.exit(fails ? 1 : 0);
