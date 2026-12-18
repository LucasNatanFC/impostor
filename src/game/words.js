// Temas, níveis e sorteio das palavras do jogo. As listas ficam em content/<idioma>/words.js;
// aqui fica só a lógica, igual para todos os idiomas.
// O idioma das palavras é o da sala (o de quem criou), passado como `lang`; sem ele, português.
import * as PT from './content/pt/words.js';
import * as EN from './content/en/words.js';

const CONTENT = { pt: PT, en: EN };
const content = (lang) => CONTENT[lang] ?? PT;

export const DEFAULT_LEVEL = 'medio';

// Ids, +18 e nomes em português. Os ids são os mesmos em todos os idiomas (tests/i18n.mjs confere).
export const LEVELS = PT.LEVELS;
export const CATEGORIES = PT.CATEGORIES;
export const ALL = { id: 'tudo', label: PT.ALL_LABEL };

export const levelsFor = (lang) => content(lang).LEVELS;
export const categoriesFor = (lang) => content(lang).CATEGORIES;

const byId = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
const levelIds = new Set(LEVELS.map((l) => l.id));

// Palavras +18 (bebida): nunca são um tema na tela; entram dentro de outro tema (mergeInto) quando o app libera.
export const isAdultCat = (id) => !!byId[id]?.adult;
// Tema que aparece no lugar de um id antigo de +18 (configuração salva com 'festa18' vira 'festa').
export const shownCatId = (id) => byId[id]?.mergeInto ?? id;
// Listas +18 que entram junto do tema `id` quando `allowed` libera.
export const extrasFor = (id, allowed) => CATEGORIES.filter((c) => c.adult && c.mergeInto === id && !!allowed?.includes(c.id));

export function labelFor(id, lang = 'pt') {
  const c = content(lang);
  if (id === ALL.id) return c.ALL_LABEL;
  return c.CATEGORIES.find((x) => x.id === id)?.label ?? c.ALL_LABEL;
}
export const levelOf = (id) => (levelIds.has(id) ? id : DEFAULT_LEVEL);
export const levelLabel = (id, lang = 'pt') => levelsFor(lang).find((l) => l.id === levelOf(id)).label;

// Lista de { word, cat } para o tema e o nível escolhidos ("tudo" junta todos os temas, sem repetir palavra).
// `allowed` (lista de ids): no "Todos os temas", só sorteia desses (temas liberados no modo grátis).
// Palavras +18 só entram dentro do tema delas (Festa), escolhido sozinho, e só quando estão em `allowed`.
// Saem com o id do tema da tela (cat: 'festa'), então ninguém vê "+18" na carta.
export function poolFor(catId, level = DEFAULT_LEVEL, allowed = null, lang = 'pt') {
  const list = categoriesFor(lang);
  const inLang = Object.fromEntries(list.map((c) => [c.id, c]));
  const lv = levelOf(level);
  const id = shownCatId(catId);
  const open = (c) => (allowed ? allowed.includes(c.id) : !c.adult);
  const safe = list.filter((c) => !c.adult);
  // "Tudo" nunca sorteia palavra +18.
  const all = list.filter((c) => open(c) && !c.adult);
  const one = inLang[id] && !inLang[id].adult ? inLang[id] : null;
  const cats = one ? [one, ...extrasFor(one.id, allowed).map((c) => inLang[c.id])] : all.length ? all : safe;
  const seen = new Set();
  const pool = [];
  for (const c of cats) {
    for (const word of c.words[lv]) {
      const k = word.toLocaleLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      pool.push({ word, cat: c.mergeInto ?? c.id });
    }
  }
  return pool;
}
