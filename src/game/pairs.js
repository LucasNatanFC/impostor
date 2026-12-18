// Sorteio dos pares de palavras parecidas. As listas ficam em content/<idioma>/pairs.js.
import { CATEGORIES, levelOf, shownCatId, extrasFor } from './words.js';
import { PAIRS as PT } from './content/pt/pairs.js';
import { PAIRS as EN } from './content/en/pairs.js';

const BY_LANG = { pt: PT, en: EN };
export const PAIRS = PT;
export const pairsByLang = (lang) => BY_LANG[lang] ?? PT;

// Lista de { pair: [a, b], cat } pro tema e nível ("tudo" junta todos os temas).
// `allowed` (lista de ids): no "Todos os temas", só sorteia desses (temas liberados no modo grátis).
// Pares +18 só entram dentro do tema deles (Festa), escolhido sozinho, quando estão em `allowed`, como no poolFor.
export function pairsFor(catId, level, allowed = null, lang = 'pt') {
  const lists = pairsByLang(lang);
  const lv = levelOf(level);
  const id = shownCatId(catId);
  const open = (c) => (allowed ? allowed.includes(c.id) : !c.adult);
  // "Tudo" nunca sorteia par +18.
  const all = CATEGORIES.filter((c) => open(c) && !c.adult).map((c) => c.id);
  const safe = CATEGORIES.filter((c) => !c.adult).map((c) => c.id);
  const one = lists[id] && CATEGORIES.some((c) => c.id === id && !c.adult);
  const cats = one ? [id, ...extrasFor(id, allowed).map((c) => c.id)] : all.length ? all : safe;
  const out = [];
  for (const cat of cats) for (const pair of lists[cat]?.[lv] || []) out.push({ pair, cat: shownCatId(cat) });
  return out;
}

export const pairKey = (pair) => pair.join('|');
