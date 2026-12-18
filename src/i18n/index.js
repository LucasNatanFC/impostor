// @ts-check
// Idioma das telas. A chave de cada texto é a própria frase em português:
//   t('Criar sala')                      → "Criar sala" ou "Create room"
//   t('Passe o celular para {nome}', { nome })
// Português não precisa de dicionário; o inglês fica em en.js (frase em português → inglês).
// Frase sem tradução aparece em português, e tests/i18n.mjs aponta qual faltou.
//
// Este módulo não importa nada do app: as regras do jogo (src/game) também podem usar.
import EN from './en.js';

/** @typedef {'pt' | 'en'} Lang */

export const LANGS = /** @type {const} */ (['pt', 'en']);
export const LANG_KEY = 'migue:idioma';

/** @type {Record<Lang, Record<string, string>>} */
const DICTS = { pt: {}, en: EN };

/** @param {unknown} v @returns {Lang} */
export const langOf = (v) => (v === 'en' ? 'en' : 'pt');

// Primeira abertura: português se o celular estiver em português, inglês para qualquer outro.
/** @param {{ languages?: readonly string[], language?: string } | undefined} [nav] @returns {Lang} */
export function deviceLang(nav = globalThis.navigator) {
  const list = nav?.languages?.length ? nav.languages : [nav?.language || 'pt-BR'];
  return /^pt\b/i.test(list[0] || '') ? 'pt' : 'en';
}

/** @returns {Lang | null} */
function savedLang() {
  try {
    const v = globalThis.localStorage?.getItem(LANG_KEY);
    return v === 'pt' || v === 'en' ? v : null;
  } catch { return null; }
}

/** @type {Lang} */
// Fora do navegador (testes no Node, que também tem navigator), português.
let current = savedLang() ?? (globalThis.document ? deviceLang() : 'pt');

/** @returns {Lang} */
export const getLang = () => current;

// Troca o idioma e guarda a escolha neste celular.
/** @param {Lang} lang */
export function setLang(lang) {
  current = langOf(lang);
  try { globalThis.localStorage?.setItem(LANG_KEY, current); } catch { /* sem armazenamento */ }
  syncDocument();
}

// <html lang> e o título da aba acompanham o idioma (leitores de tela usam o lang).
export function syncDocument() {
  const doc = globalThis.document;
  if (!doc) return;
  doc.documentElement.lang = current === 'en' ? 'en' : 'pt-BR';
  doc.title = current === 'en' ? 'Migué: The Impostor Game' : 'Migué: Jogo do Impostor';
}

// Formato de data, número e ordem alfabética do idioma atual.
export const locale = () => (current === 'en' ? 'en' : 'pt-BR');

/**
 * Texto no idioma atual. `{nome}` na frase é trocado por vars.nome.
 * @param {string} pt frase em português (a chave)
 * @param {Record<string, string | number>} [vars]
 * @param {Lang} [lang] idioma diferente do atual (ex.: o da sala)
 */
export function t(pt, vars, lang = current) {
  const s = DICTS[lang][pt] ?? pt;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
}

// "Ana, Bia e Caio" / "Ana, Bia and Caio"
/** @param {string[]} names @param {Lang} [lang] */
export function joinList(names, lang = current) {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} ${t('e', undefined, lang)} ${names.at(-1)}`;
}

export const _dicts = DICTS; // para os testes
