// Modo de um celular: a roda inteira joga num aparelho só, sem internet.
// O celular passa de mão em mão: cada pessoa vê a própria carta, depois (se quiser)
// vota escondido, e o impostor pego chuta a palavra. As regras são as mesmas do modo
// com QR code (rules.js); aqui fica só o andamento da partida, sem tela.

import { CATEGORIES, ALL, DEFAULT_LEVEL, poolFor, labelFor, levelOf } from './words.js';
import { pairsFor, pairKey } from './pairs.js';
import { guessMatches, guessersFor, scoreboard, awards } from './rules.js';
import { randInt, randomId, shuffle } from './random.js';

export const LOCAL_MIN = 3;
export const LOCAL_MAX = 20;
export const TIMERS = [0, 60, 120, 180, 300]; // segundos; 0 = sem cronômetro
export const VOTE_MODES = ['phone', 'point']; // votar no celular | apontar o dedo
export const ROOM_VOTER = 'roda'; //            quem "vota" na melhor dica quando a roda decide junta

export const maxImpostors = (n) => (n >= 9 ? 3 : n >= 6 ? 2 : 1);
const cleanName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 20);
const cleanText = (s, max = 30) => {
  const w = String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  return w && w.charAt(0).toLocaleUpperCase('pt-BR') + w.slice(1);
};
const sameName = (a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }) === 0;
const catIds = new Set([ALL.id, ...CATEGORIES.map((c) => c.id)]);

// ---------- jogadores e opções ----------

export function newGame(names = [], settings = {}) {
  const G = {
    v: 1,
    kind: 'local',
    created: Date.now(),
    players: [],
    settings: {
      cat: ALL.id, level: DEFAULT_LEVEL, impostors: 1, hint: true, similar: false, timer: 0, vote: 'phone',
    },
    used: [],
    usedPairs: [],
    round: null,
    history: [],
    names: {},
    scoreFrom: 0,
  };
  for (const n of names) addPlayer(G, n);
  for (const [k, v] of Object.entries(settings)) setSetting(G, k, v);
  return G;
}

// Devolve null se entrou, ou o motivo: 'empty', 'duplicate', 'full', 'playing'.
export function addPlayer(G, name) {
  const n = cleanName(name);
  if (!n) return 'empty';
  if (G.players.length >= LOCAL_MAX) return 'full';
  if (G.players.some((p) => sameName(p.name, n))) return 'duplicate';
  if (busy(G)) return 'playing';
  const used = new Set(G.players.map((p) => p.c));
  let c = 0;
  while (used.has(c) && c < 8) c++;
  const id = randomId(8);
  G.players.push({ id, name: n, c: c % 8 });
  G.names[id] = n;
  clampImpostors(G);
  return null;
}

export function removePlayer(G, id) {
  if (busy(G)) return false;
  const before = G.players.length;
  G.players = G.players.filter((p) => p.id !== id);
  clampImpostors(G);
  return G.players.length < before;
}

// Troca a posição na roda (a ordem é a ordem de passar o celular).
export function movePlayer(G, id, d) {
  if (busy(G)) return false;
  const i = G.players.findIndex((p) => p.id === id);
  const j = i + d;
  if (i < 0 || j < 0 || j >= G.players.length) return false;
  [G.players[i], G.players[j]] = [G.players[j], G.players[i]];
  return true;
}

export const maxImpFor = (G) => maxImpostors(G.players.length);
const clampImpostors = (G) => {
  G.settings.impostors = Math.max(1, Math.min(G.settings.impostors, maxImpFor(G)));
};

export function setSetting(G, key, value) {
  const s = G.settings;
  if (key === 'impostors') s.impostors = Math.max(1, Math.min(maxImpFor(G), Number(value) || 1));
  else if (key === 'cat') s.cat = catIds.has(value) ? value : ALL.id;
  else if (key === 'level') s.level = levelOf(value);
  else if (key === 'timer') s.timer = TIMERS.includes(Number(value)) ? Number(value) : 0;
  else if (key === 'vote') s.vote = VOTE_MODES.includes(value) ? value : 'phone';
  else if (key === 'hint' || key === 'similar') s[key] = !!value;
}

export const canStart = (G) => G.players.length >= LOCAL_MIN && !busy(G);
// Partida no meio (cartas passando, votação, palpite): não dá pra mexer na roda.
export const busy = (G) => !!G.round && G.round.phase !== 'reveal';

// ---------- rodada ----------

function drawWord(G, rand, allowed) {
  const s = G.settings;
  if (s.similar) {
    const pool = pairsFor(s.cat, s.level, allowed);
    let fresh = pool.filter((x) => !G.usedPairs.includes(pairKey(x.pair)));
    if (!fresh.length) {
      const inPool = new Set(pool.map((x) => pairKey(x.pair)));
      G.usedPairs = G.usedPairs.filter((k) => !inPool.has(k));
      fresh = pool;
    }
    const pick = fresh[rand(fresh.length)];
    G.usedPairs.push(pairKey(pick.pair));
    const flip = rand(2);
    return { word: pick.pair[flip], impWord: pick.pair[1 - flip], cat: pick.cat };
  }
  const pool = poolFor(s.cat, s.level, allowed);
  let fresh = pool.filter((w) => !G.used.includes(w.word));
  if (!fresh.length) {
    const inPool = new Set(pool.map((w) => w.word));
    G.used = G.used.filter((w) => !inPool.has(w));
    fresh = pool;
  }
  const pick = fresh[rand(fresh.length)];
  G.used.push(pick.word);
  return { word: pick.word, impWord: null, cat: pick.cat };
}

// Guarda a rodada revelada no histórico antes de começar a próxima.
function archiveRound(G) {
  const r = G.round;
  if (r?.phase !== 'reveal') return;
  const { n, participants, impostors, votes, pointed, noVote, guessers, guesses, rulings, tips } = r;
  G.history.push({ n, participants, impostors, votes, pointed, noVote, guessers, guesses, rulings, tips });
}

// `allowed`: temas que o "Todos os temas" pode sortear (modo grátis); null = todos.
export function startRound(G, rand = randInt, allowed = null) {
  if (!canStart(G)) return null;
  archiveRound(G);
  const participants = G.players.map((p) => p.id);
  const nImp = Math.max(1, Math.min(G.settings.impostors, maxImpostors(participants.length)));
  const { word, impWord, cat } = drawWord(G, rand, allowed);
  G.round = {
    n: (G.round?.n ?? 0) + 1,
    participants,
    impostors: shuffle(participants, rand).slice(0, nImp),
    word,
    impWord,
    similar: !!impWord,
    cat,
    hint: G.settings.hint && !impWord ? labelFor(cat) : null,
    first: participants[rand(participants.length)],
    vote: G.settings.vote,
    timer: G.settings.timer,
    phase: 'pass', //  'pass' → 'playing' → 'voting' | 'pointing' → 'guess' → 'reveal'
    at: 0, //          quantas pessoas já viram a carta / votaram / chutaram
  };
  return G.round;
}

// O que a pessoa vê ao segurar o papel (mesmo formato da carta do modo com QR code).
export function cardFor(r, id) {
  if (!r?.participants.includes(id)) return null;
  if (r.similar && r.impostors.includes(id)) return { n: r.n, role: 'civil', word: r.impWord };
  if (r.impostors.includes(id)) return { n: r.n, role: 'impostor', multi: r.impostors.length > 1, hint: r.hint };
  return { n: r.n, role: 'civil', word: r.word };
}

// Com quem o celular tem que estar agora (null quando a roda toda olha junto).
export function holder(r) {
  if (!r) return null;
  if (r.phase === 'pass' || r.phase === 'voting') return r.participants[r.at] ?? null;
  if (r.phase === 'guess') return r.guessers[r.at] ?? null;
  return null;
}

// A pessoa da vez viu a carta. Quando todo mundo viu, a rodada começa.
export function cardSeen(r) {
  if (r?.phase !== 'pass') return false;
  r.at++;
  if (r.at >= r.participants.length) {
    r.phase = 'playing';
    r.at = 0;
  }
  return true;
}

export function startTimer(r, now = Date.now()) {
  if (r?.phase !== 'playing' || !r.timer) return false;
  r.timerEnds = now + r.timer * 1000;
  return true;
}

export const timeLeft = (r, now = Date.now()) => (r?.timerEnds ? Math.max(0, Math.ceil((r.timerEnds - now) / 1000)) : null);

export function openVoting(r) {
  if (r?.phase !== 'playing') return false;
  if (r.vote === 'point') {
    r.phase = 'pointing';
  } else {
    r.phase = 'voting';
    r.votes = {};
    r.at = 0;
  }
  return true;
}

export const voteLimit = (r) => Math.max(1, r?.impostors?.length ?? 1);

// Voto escondido de quem está com o celular: até um nome por impostor, nunca o próprio.
export function castVote(r, voter, targets) {
  if (r?.phase !== 'voting' || holder(r) !== voter) return false;
  const list = [...new Set(targets)];
  if (!list.length || list.length > voteLimit(r)) return false;
  if (list.some((t) => t === voter || !r.participants.includes(t))) return false;
  r.votes[voter] = list.length === 1 ? list[0] : list;
  r.at++;
  if (r.at >= r.participants.length) endVoting(r);
  return true;
}

// "Apontar o dedo": a roda aponta junto e o celular anota quem ficou acusado.
// Lista vazia = deu empate (ninguém acusado).
export function point(r, targets) {
  if (r?.phase !== 'pointing') return false;
  const list = [...new Set(targets)];
  if (list.length > voteLimit(r) || list.some((t) => !r.participants.includes(t))) return false;
  r.pointed = list;
  endVoting(r);
  return true;
}

// Revelar sem votar (a roda votou de outro jeito ou não quis votar): todo impostor pode chutar.
export function skipVoting(r) {
  if (!['playing', 'voting', 'pointing'].includes(r?.phase)) return false;
  r.votes = {};
  delete r.pointed;
  r.noVote = true;
  endVoting(r);
  return true;
}

function endVoting(r) {
  r.votes ??= {};
  Object.assign(r, { guesses: {}, rulings: {}, tips: {}, at: 0 });
  r.guessers = guessersFor(r);
  r.phase = r.guessers.length ? 'guess' : 'reveal';
}

// Chute do impostor da vez (uma chance só). Quando todos chutaram, a palavra aparece.
export function takeGuess(r, id, text) {
  if (r?.phase !== 'guess' || holder(r) !== id) return false;
  const t = cleanText(text);
  if (!t) return false;
  r.guesses[id] = { text: t, ok: guessMatches(t, r.word) };
  r.at++;
  if (r.at >= r.guessers.length) r.phase = 'reveal';
  return true;
}

// Pula o palpite de quem ainda não chutou e mostra a palavra.
export function showWord(r) {
  if (r?.phase !== 'guess') return false;
  r.phase = 'reveal';
  return true;
}

// A roda decide se o palpite vale (o app já aceita acento, maiúscula e plural).
export function rule(r, id, ok) {
  if (r?.phase !== 'reveal' || !r.guesses?.[id] || typeof ok !== 'boolean') return false;
  r.rulings[id] = ok;
  return true;
}

// Melhor dica da rodada, escolhida pela roda junta. Tocar de novo desfaz.
export function bestTip(r, target) {
  if (r?.phase !== 'reveal') return false;
  if (target && !r.participants.includes(target)) return false;
  r.tips = target && r.tips?.[ROOM_VOTER] !== target ? { [ROOM_VOTER]: target } : {};
  return true;
}

// ---------- placar ----------

export function scoreTable(G) {
  const from = G.scoreFrom ?? 0;
  const done = G.history.filter((x) => x.n > from);
  const cur = G.round?.phase === 'reveal' && G.round.n > from ? [G.round] : [];
  const all = [...done, ...cur];
  if (!all.length) return null;
  const { total, stats, last } = scoreboard(all);
  delete total[ROOM_VOTER];
  delete stats[ROOM_VOTER];
  const delta = cur.length ? last : {};
  const nameOf = (id) => G.names[id] ?? G.players.find((p) => p.id === id)?.name ?? 'alguém';
  const here = new Set(G.players.map((p) => p.id));
  const ids = new Set([...here, ...Object.keys(total)]);
  const rows = [...ids]
    .filter((id) => here.has(id) || total[id])
    .map((id) => ({
      id, name: nameOf(id), pts: total[id] || 0, delta: delta[id] || 0, c: G.players.find((p) => p.id === id)?.c ?? null,
    }))
    .sort((a, b) => b.pts - a.pts || a.name.localeCompare(b.name, 'pt-BR'));
  const aw = awards(stats).map((a) => ({ title: a.title, desc: a.desc, names: a.ids.map(nameOf) }));
  return { rounds: all.length, rows, awards: aw };
}

export function resetScore(G) {
  G.history = [];
  G.scoreFrom = G.round?.n ?? 0;
}
