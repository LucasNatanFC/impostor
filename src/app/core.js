// Constantes, elementos da página e utilitários sem estado.
import { normalize } from '../game/rules.js';
import { vibrate } from '../services/native.js';

const MIN_PLAYERS = 3;
const ROOM_TTL = 12 * 60 * 60 * 1000; // a sala do anfitrião é retomada por até 12h
const HOST_KEY = 'impostor:anfitriao';
const NAME_KEY = 'impostor:nome';
const AGE_KEY = 'migue:idade'; // faixa de idade da primeira abertura (só no app): 'menos13' | '13a17' | '18mais'
const ROOM_SEARCH_MS = 12_000; // convite sem resposta da sala depois disso: explica e oferece saída
const meKey = (room) => `impostor:jogador:${room}`;
// Sala em que este aparelho está jogando como convidado: o app volta pra ela se fechar no meio.
const ACTIVE_KEY = 'migue:sala-jogando';
const ACTIVE_TTL = 3 * 60 * 60 * 1000; // sem notícia da sala há mais que isso: não volta sozinho
const HOST_AWAY_GRACE = 15_000; // anfitrião sumiu há menos que isso: nem avisa (tela apagando, troca de rede)
const HOST_AWAY_LONG = 90_000; //  depois disso, pede pra ele abrir o app de novo

// Só para testes locais: abra com ?broker=ws://127.0.0.1:9001
const testBroker = new URLSearchParams(location.search).get('broker');

const app = document.getElementById('app');
const bannerEl = document.getElementById('banner');
const toastEl = document.getElementById('toast');
const dlg = document.getElementById('dlg');

// ---------- utilitários ----------

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const cleanName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 20);
const maxImpostors = (n) => (n >= 9 ? 3 : n >= 6 ? 2 : 1);

// Palavra escrita pelo juiz: espaços arrumados e a primeira letra maiúscula, como as da lista.
function cleanWord(s, max = 30) {
  const w = String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  return w && w.charAt(0).toLocaleUpperCase('pt-BR') + w.slice(1);
}

// Modo juiz: alguém fica de fora a cada rodada, então a sala precisa de uma pessoa a mais.
const judgeOn = (H) => !!H?.settings?.judge;
const minPlayers = (H) => MIN_PLAYERS + (judgeOn(H) ? 1 : 0);
// Quem está na rodada nova: quem está conectado, mais quem caiu há pouco (tela que apagou e já volta).
// Quem está fora há mais de OFF_GRACE_MS fica pra próxima (volta tocando no nome).
const OFF_GRACE_MS = 25_000;
const activeIds = (H, now = Date.now()) => H.players
  .filter((p) => p.id === H.id || p.on !== false || (p.offAt && now - p.offAt < OFF_GRACE_MS))
  .map((p) => p.id);
// Juiz, impostor e quem começa saem só de quem está conectado agora (quem caiu há pouco só recebe a carta).
// Se ninguém da lista está conectado, usa a lista inteira.
function rolePool(H, ids) {
  const live = ids.filter((id) => id === H.id || H.players.find((p) => p.id === id)?.on !== false);
  return live.length ? live : ids;
}
// Nome repetido na sala ganha um número ("Ana 2"), pra roda e votação não confundirem.
function uniqueName(H, id, name) {
  const taken = new Set(H.players.filter((p) => p.id !== id).map((p) => normalize(p.name)));
  if (!taken.has(normalize(name))) return name;
  for (let i = 2; i < 100; i++) {
    const tail = ` ${i}`;
    const alt = name.slice(0, 20 - tail.length).trimEnd() + tail;
    if (!taken.has(normalize(alt))) return alt;
  }
  return name;
}
const maxImpFor = (H) => maxImpostors(H.players.length - (judgeOn(H) ? 1 : 0));
const inPlay = (r) => r.participants.filter((id) => id !== r.judge);
const similarOn = (H) => !!H?.settings?.similar;

// Em quantos nomes cada um pode votar: um por impostor da rodada.
const voteLimit = (r) => Math.max(1, r?.imps ?? r?.impostors?.length ?? 1);
const nameIn = (players, id) => players.find((p) => p.id === id)?.name ?? 'alguém';

// Cor de cada jogador (bolinha ao lado do nome): índice 0–7, escolhido quando a pessoa entra.
const PLAYER_COLORS = 8;
function colorOf(players, id) {
  const c = players.find((p) => p.id === id)?.c;
  return Number.isInteger(c) ? c % PLAYER_COLORS : null;
}
const pcStyle = (c) => (c === null || c === undefined ? '' : ` style="--pc: var(--p${c})"`);
const pcOf = (players, id) => pcStyle(colorOf(players, id));
const pcClass = (players, id) => (colorOf(players, id) === null ? '' : ' has-pc');

function nextColor(players) {
  const used = new Set(players.map((p) => p.c).filter(Number.isInteger));
  for (let i = 0; i < PLAYER_COLORS; i++) if (!used.has(i)) return i;
  return players.length % PLAYER_COLORS;
}

// Vibra só depois de a pessoa ter tocado na tela (antes disso o navegador bloqueia e reclama).
const buzz = (ms) => {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  vibrate(ms);
};

const store = {
  get(k) {
    try { return JSON.parse(localStorage.getItem(k)); } catch { return null; }
  },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* armazenamento indisponível */ }
  },
  del(k) {
    try { localStorage.removeItem(k); } catch { /* idem */ }
  },
};

export {
  ACTIVE_KEY, ACTIVE_TTL, AGE_KEY, HOST_AWAY_GRACE, HOST_AWAY_LONG, HOST_KEY, NAME_KEY,
  ROOM_SEARCH_MS, ROOM_TTL, activeIds, app, bannerEl, buzz, cleanName, cleanWord, colorOf, dlg, esc,
  inPlay, judgeOn, maxImpFor, maxImpostors, meKey, minPlayers, nameIn, nextColor, pcClass, pcOf,
  pcStyle, rolePool, similarOn, store, testBroker, toastEl, uniqueName, voteLimit,
};
