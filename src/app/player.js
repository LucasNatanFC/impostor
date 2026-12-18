// Convidado: entra na sala, recebe a carta e manda voto, palavra e palpite.
import { seal, unseal, importRoomKey, newKeyPair, deriveShared, randomId, randInt } from '../services/net.js';
import { openRoom, isKnownServer, SUPABASE_SERVER } from '../services/transport.js';
import { ALL, poolFor, labelFor } from '../game/words.js';
import { pairsFor } from '../game/pairs.js';
import { asList } from '../game/rules.js';
import { isNative, holdRoom } from '../services/native.js';
import { PLAY_URL } from '../services/config.js';
import { ACTIVE_KEY, HOST_AWAY_GRACE, HOST_AWAY_LONG, NAME_KEY, ROOM_SEARCH_MS, buzz, dlg, esc, meKey, store, testBroker, voteLimit } from './core.js';
import { S, adultOk, allowedCats, cid, guestAds, money, rt, setConn, shared, track } from './state.js';
import { finishChoosing, redrawJudge, ruleGuess, saveHost, schedulePublish, takeGuess } from './host.js';
import { render, renderBanner, toast } from './render.js';
import { keepAwake } from './events.js';
import { getLang, langOf, t } from '../i18n/index.js';

// Idioma das palavras da sala: o do anfitrião (sala de versão antiga, sem lang: português).
const roomLang = () => (S.mode === 'host' ? getLang() : langOf(S.view?.lang ?? 'pt'));

function parseInvite() {
  if (!location.hash) return null;
  const h = new URLSearchParams(location.hash.slice(1));
  const room = h.get('r');
  const key = h.get('k');
  const b = h.get('b');
  if (!room && !key) return null;
  if (!/^[A-Za-z0-9]{8,32}$/.test(room || '') || !/^[A-Za-z0-9_-]{22}$/.test(key || '')) return 'invalid';
  let broker = 0;
  if (b) broker = /^\d+$/.test(b) ? Number(b) : b;
  if (typeof broker === 'string' && broker !== testBroker && broker !== SUPABASE_SERVER) return 'invalid';
  if (!isKnownServer(broker)) return 'invalid';
  return { room, key, broker };
}

const saveMe = () => S.me && store.set(meKey(S.invite.room), S.me);

async function playerOpen() {
  let me = store.get(meKey(S.invite.room));
  if (!me?.id || !me?.kp?.pub) {
    me = { id: randomId(10), kp: await newKeyPair(), name: '', joined: false };
  }
  S.me = me;
  saveMe();
  guestAds.reset();
  rt.roomKey = await importRoomKey(S.invite.key);
  rt.net = await openRoom({
    room: S.invite.room,
    role: 'player',
    me: me.id,
    server: S.invite.broker,
    farewell: await seal(rt.roomKey, { t: 'off', id: me.id, cid }),
    onReady: () => S.me?.joined && sendHello(),
    onMessage: playerOnMessage,
    onStatus: setConn,
  });
  // Sala encerrada, expirada ou anfitrião sem internet: sem isso a tela ficava em "Procurando a sala…" pra sempre.
  S.searchSlow = false;
  setTimeout(() => {
    if (S.mode === 'player' && !S.view) {
      S.searchSlow = true;
      render();
    }
  }, ROOM_SEARCH_MS);
  render();
}

// seat: id de quem caiu da rodada e está voltando por outro caminho (assume o lugar dele).
async function playerJoin(name, seat = null) {
  if (!S.me.joined) track('qr_join', { via: isNative() ? 'app' : 'web' });
  S.me.name = name;
  S.me.joined = true;
  if (seat) S.me.seat = seat;
  saveMe();
  store.set(NAME_KEY, name);
  rememberRoom(true);
  keepAwake();
  holdRoom(true);
  await sendHello();
  render();
}

// Lugares vagos da rodada em andamento: quem está nela e caiu (sem conexão).
function openSeats(v) {
  const r = v?.round;
  if (!r || r.phase === 'reveal' || !v.players) return [];
  return v.players.filter((p) => !p.on && p.id !== v.host?.id && r.participants?.includes(p.id));
}

// Guarda (ou esquece) a sala em que o aparelho está jogando, pra voltar se o app fechar no meio.
let roomSavedAt = 0;
function rememberRoom(force = false) {
  if (!S.invite || !S.me?.joined) return;
  if (!force && Date.now() - roomSavedAt < 60_000) return;
  roomSavedAt = Date.now();
  const { room, key, broker } = S.invite;
  store.set(ACTIVE_KEY, { room, key, broker, at: roomSavedAt });
}
function forgetRoom() {
  roomSavedAt = 0;
  store.del(ACTIVE_KEY);
}

async function sendHello(rejoin = false) {
  if (!rt.net || !S.me) return;
  rt.lastHello = Date.now();
  // adult: este celular tem 18+ pela Google Play (o anfitrião só põe bebida no Festa se todos tiverem).
  const hello = { t: 'hello', id: S.me.id, name: S.me.name, pub: S.me.kp.pub, cid, rejoin, ...(adultOk() ? { adult: true } : {}), ...(S.me.seat ? { seat: S.me.seat } : {}) };
  rt.net.send('inbox', await seal(rt.roomKey, hello));
}

// ---------- voto e palavra do juiz: mandar até o anfitrião confirmar ----------

let lastVote = 0;
let lastWord = 0;
let lastGuess = 0;
let retryTimer = null;

// Quem já votou, no formato novo ({id: versão}) ou antigo ([id]).
const votedIds = (r) => (Array.isArray(r?.voted) ? r.voted : Object.keys(r?.voted || {}));

function votePending() {
  const v = S.me?.vote;
  const r = S.view?.round;
  if (!v || r?.phase !== 'voting' || r.n !== v.n) return false;
  if (Array.isArray(r.voted)) return !r.voted.includes(S.me.id);
  return (r.acks || r.voted)?.[S.me.id] !== v.seq;
}

// Meu voto atual nesta rodada (lista de nomes circulados).
// Só vale voto em quem está na rodada: se alguém voltou por outro celular, o id antigo some
// daqui (sem isso, a próxima mudança de voto levaria um id que não existe e seria recusada).
const myTargets = (r) => (S.me?.vote?.n === r.n
  ? asList(S.me.vote.targets ?? S.me.vote.target).filter((id) => !r.participants || r.participants.includes(id))
  : []);

// Circular/descircular um nome. Com 1 impostor, trocar de nome; com mais, até o limite.
// Devolve null quando não muda nada (ex.: já circulou o máximo).
function toggleVote(cur, target, limit) {
  if (limit <= 1) return cur[0] === target ? null : [target];
  if (cur.includes(target)) return cur.filter((x) => x !== target);
  return cur.length < limit ? [...cur, target] : null;
}

function wordPending() {
  const w = S.me?.judgeWord;
  const r = S.view?.round;
  return !!w && r?.phase === 'choosing' && r.judge === S.me.id && r.n === w.n && r.draw === w.draw;
}

function guessPending() {
  const g = S.me?.guess;
  const r = S.view?.round;
  return !!g && r?.phase === 'guess' && r.n === g.n && !asList(r.guessed).includes(S.me.id);
}

// O celular pode perder a conexão no meio do caminho: reenvia até o anfitrião confirmar.
function scheduleRetry() {
  clearTimeout(retryTimer);
  if (!votePending() && !wordPending() && !guessPending()) return;
  retryTimer = setTimeout(async () => {
    if (votePending()) await sendVote();
    if (wordPending()) await sendWord();
    if (guessPending()) await sendGuess();
    scheduleRetry();
  }, 4000);
}

async function sendVote() {
  const v = S.me?.vote;
  const r = S.view?.round;
  if (!v || r?.phase !== 'voting' || r.n !== v.n || !rt.hostKey || !rt.net) return;
  lastVote = Date.now();
  const box = await seal(rt.hostKey, { n: v.n, targets: asList(v.targets ?? v.target), seq: v.seq });
  rt.net.send('inbox', await seal(rt.roomKey, { t: 'vote', id: S.me.id, box }));
  scheduleRetry();
}

async function sendWord() {
  const w = S.me?.judgeWord;
  if (!wordPending() || !rt.hostKey || !rt.net) return;
  lastWord = Date.now();
  const box = await seal(rt.hostKey, { n: w.n, draw: w.draw, word: w.word, hint: w.hint, impWord: w.impWord });
  rt.net.send('inbox', await seal(rt.roomKey, { t: 'word', id: S.me.id, box }));
  scheduleRetry();
}

// Mensagem cifrada só pro anfitrião (palpite, decisão do juiz).
async function sendSecret(kind, payload) {
  if (!rt.hostKey || !rt.net) return;
  const box = await seal(rt.hostKey, payload);
  rt.net.send('inbox', await seal(rt.roomKey, { t: kind, id: S.me.id, box }));
}

async function sendGuess() {
  if (!guessPending()) return;
  lastGuess = Date.now();
  await sendSecret('guess', { n: S.me.guess.n, text: S.me.guess.text });
  scheduleRetry();
}

// O impostor pego chuta a palavra (uma chance).
async function submitGuess(text) {
  if (S.mode === 'host') return takeGuess(S.host.id, text);
  const r = S.view?.round;
  if (r?.phase !== 'guess' || !asList(r.guessers).includes(S.me.id) || S.me.guess?.n === r.n) return;
  S.me.guess = { n: r.n, text };
  saveMe();
  render();
  await sendGuess();
}

// "Valeu" / "não valeu" pro palpite (anfitrião ou juiz).
async function castRuling(target, ok) {
  if (S.mode === 'host') return ruleGuess(target, ok);
  const r = S.view?.round;
  if (r?.phase !== 'reveal' || r.judge !== S.me.id) return;
  await sendSecret('rule', { n: r.n, target, ok });
}

// Voto do anfitrião fica direto na rodada; o dos jogadores vai cifrado pro anfitrião.
async function castVote(target) {
  if (S.mode === 'host') {
    const r = S.host?.round;
    if (r?.phase !== 'voting' || S.host.id === r.judge || target === S.host.id || target === r.judge || !r.participants.includes(target)) return;
    const next = toggleVote(asList(r.votes[S.host.id]), target, voteLimit(r));
    if (!next) return;
    if (next.length) r.votes[S.host.id] = next;
    else delete r.votes[S.host.id];
    r.vseq ??= {};
    r.vseq[S.host.id] = (r.vseq[S.host.id] ?? 0) + 1;
    saveHost();
    schedulePublish();
    render();
    return;
  }
  const r = S.view?.round;
  if (r?.phase !== 'voting' || S.me.id === r.judge || target === S.me.id || target === r.judge || !r.participants.includes(target)) return;
  const next = toggleVote(myTargets(r), target, voteLimit(r));
  if (!next) return;
  const seq = S.me.vote?.n === r.n ? (S.me.vote.seq ?? 0) + 1 : 1;
  S.me.vote = { n: r.n, targets: next, seq };
  saveMe();
  render();
  await sendVote();
}

// O juiz escreveu a palavra.
async function submitWord(word, hint, impWord) {
  if (S.mode === 'host') {
    if (S.host.round?.judge === S.host.id) await finishChoosing(word, hint, impWord);
    return;
  }
  const r = S.view?.round;
  if (r?.phase !== 'choosing' || r.judge !== S.me.id) return;
  S.me.judgeWord = { n: r.n, draw: r.draw, word, hint, impWord };
  saveMe();
  render();
  await sendWord();
}

// O juiz não quer escolher: pede pro anfitrião sortear outra pessoa.
async function passJudge() {
  if (S.mode === 'host') return redrawJudge();
  const r = S.view?.round;
  if (r?.phase !== 'choosing' || r.judge !== S.me.id || !rt.net) return;
  rt.net.send('inbox', await seal(rt.roomKey, { t: 'pass', id: S.me.id, n: r.n, draw: r.draw }));
  toast(t('Pedido enviado. Já vão sortear outro juiz.'));
}

// Convidado (juiz) recebe sugestões do tema escolhido, sempre sem palavras de bebida.
const suggestCats = () => (S.mode === 'host' ? allowedCats() : null);

function suggestWord() {
  const src = S.mode === 'host' ? S.host.settings : S.view;
  const input = document.getElementById('palavra');
  const theme = document.getElementById('tema');
  const imp = document.getElementById('palavra-impostor');
  let word;
  let cat;
  if (imp) {
    // Palavra parecida: sugere um par inteiro.
    const pool = pairsFor(src?.cat || ALL.id, src?.level, suggestCats(src), roomLang());
    const pick = pool[randInt(pool.length)];
    const flip = randInt(2);
    word = pick.pair[flip];
    imp.value = pick.pair[1 - flip];
    imp.classList.remove('is-empty');
    cat = pick.cat;
  } else {
    const pool = poolFor(src?.cat || ALL.id, src?.level, suggestCats(src), roomLang());
    const pick = pool[randInt(pool.length)];
    word = pick.word;
    cat = pick.cat;
  }
  if (input) {
    input.value = word;
    input.classList.remove('is-empty');
  }
  if (theme) theme.value = labelFor(cat, roomLang());
}

// Convidado que entrou pelo app: vê o intersticial no mesmo intervalo do anfitrião (brk no estado),
// antes da rodada seguinte começar, se jogou a rodada anterior ao vivo.
// Só quando o anfitrião está no app sem o Completo (ads: true no estado).
function playerAdCheck(st) {
  const n = guestAds.onState(st, S.me?.joined ? S.me.id : null);
  if (n === null || !isNative()) return;
  if (document.visibilityState !== 'visible' || dlg?.open) return;
  // Avisa o anfitrião quando o anúncio abre e quando fecha: a rodada espera (até um limite).
  // Os dois avisos saem em ordem (o "fechou" nunca chega antes do "abriu").
  let line = Promise.resolve();
  const tell = (on) => (line = line.then(async () => {
    try { if (rt.net && S.me) rt.net.send('inbox', await seal(rt.roomKey, { t: 'brk', id: S.me.id, n, on })); } catch { /* segue */ }
  }));
  let told = false;
  money.beforeRound('qr_player', {
    guest: true, atBreak: true, played: guestAds.played(),
    onShow: () => { told = true; return tell(true); },
  }).catch(() => {}).finally(() => { if (told) tell(false); });
}

// Convite pra baixar o app, só pra convidado no navegador do Android (no iPhone ainda não há app).
let inviteSeen = false;
const canInstallApp = () => !isNative() && /Android/i.test(navigator.userAgent || '');
function appInvite(from) {
  if (!canInstallApp() || S.config?.play_public !== true) return '';
  if (!inviteSeen) {
    inviteSeen = true;
    track('guest_invite_view', { from });
  }
  return `<div class="app-invite" data-app-invite>
      <p class="muted">${t('Curtiu? No app do Migué você cria a sua sala e chama a galera.')}</p>
      <a class="btn btn-paper" href="${esc(PLAY_URL)}" target="_blank" rel="noopener" data-invite="${esc(from)}">${t('Baixar o Migué')}</a>
    </div>`;
}

async function playerOnMessage(kind, text) {
  if (kind === 'state') {
    if (!text) return;
    let st;
    try { st = await unseal(rt.roomKey, text); } catch { return; }
    if (S.view && typeof st.seq === 'number' && st.seq < S.view.seq) return; // mensagem velha
    const prevSession = S.view?.hs;
    const wasOut = !!S.view && !!(S.view.kicked?.includes(S.me.id) || S.view.moved?.includes(S.me.id));
    const phaseKey = (r) => r && `${r.n}:${r.phase}:${r.draw ?? ''}`;
    const prevPhase = phaseKey(S.view?.round);
    S.view = st;
    if (st.host?.pub && st.host.pub !== rt.hostPubSeen) {
      rt.hostKey = await deriveShared(S.me.kp.priv, st.host.pub);
      rt.hostPubSeen = st.host.pub;
      if (rt.pendingCard) await openCard(rt.pendingCard);
    }
    const r = st.round;
    const out = st.kicked?.includes(S.me.id) || st.moved?.includes(S.me.id);
    if (S.me.joined && (st.closed || out)) {
      forgetRoom();
      holdRoom(false); // sem rodada pra segurar: o celular pode apagar a tela e fechar a conexão
    }
    if (S.me.joined && !st.closed && !out) {
      if (wasOut) holdRoom(true); // voltou pra roda (entrou de novo)
      const listed = st.players?.some((p) => p.id === S.me.id);
      rememberRoom();
      if (listed && S.me.seat) {
        delete S.me.seat;
        saveMe();
      }
      // O anfitrião reconectou ou ainda não nos viu: avisa que estamos aqui.
      const offHere = st.players?.some((p) => p.id === S.me.id && !p.on);
      if ((!listed || offHere || st.hs !== prevSession) && Date.now() - rt.lastHello > 1500) sendHello();
      // Votei (ou escrevi a palavra), mas o anfitrião não recebeu: manda de novo.
      if (votePending() && Date.now() - lastVote > 2000) sendVote();
      if (wordPending() && Date.now() - lastWord > 2000) sendWord();
      if (guessPending() && Date.now() - lastGuess > 2000) sendGuess();
      if (prevPhase && r && prevPhase !== phaseKey(r) && r.participants.includes(S.me.id)) {
        // Vibra quando é a vez de agir: virou juiz, abriu a votação ou saiu o resultado.
        if (r.phase === 'choosing' ? r.judge === S.me.id : r.phase !== 'playing') buzz(40);
      }
    }
    playerAdCheck(st);
    render();
  } else if (kind === 'host') {
    if (!text) return;
    try {
      const h = await unseal(rt.roomKey, text);
      if (h.on || !S.view || h.hs === S.view.hs) {
        if (!h.on && S.hostOnline) {
          S.hostAwaySince = Date.now();
          // O aviso só aparece se ele demorar: tela apagando ou troca de rede passam sem susto.
          setTimeout(renderBanner, HOST_AWAY_GRACE + 50);
          setTimeout(renderBanner, HOST_AWAY_LONG + 50);
        }
        if (h.on) S.hostAwaySince = 0;
        S.hostOnline = !!h.on;
      }
    } catch { /* ignora */ }
    render();
  } else if (kind === 'card') {
    if (!text) {
      S.card = null;
      render();
      return;
    }
    if (!rt.hostKey) {
      rt.pendingCard = text;
      return;
    }
    await openCard(text);
  }
}

async function openCard(text) {
  try {
    const c = await unseal(rt.hostKey, text);
    rt.pendingCard = null;
    if (S.card?.n !== c.n) buzz(60);
    S.card = c;
  } catch {
    rt.pendingCard = text;
  }
  render();
}

async function playerLeave(tellHost = true) {
  forgetRoom();
  if (S.me) {
    if (tellHost && S.me.joined && rt.net?.connected) {
      const box = rt.hostKey ? await seal(rt.hostKey, { t: 'bye', cid }) : undefined;
      rt.net.send('inbox', await seal(rt.roomKey, { t: 'bye', id: S.me.id, ...(box ? { box } : {}) }));
    }
    S.me.joined = false;
    saveMe();
  }
  await rt.net?.end();
  history.replaceState(null, '', location.pathname + location.search);
  resetSession();
  render();
}

function resetSession() {
  holdRoom(false);
  rt.net = null;
  rt.roomKey = null;
  rt.session = null;
  shared.clear();
  rt.hostKey = null;
  rt.hostPubSeen = null;
  rt.pendingCard = null;
  clearTimeout(retryTimer);
  Object.assign(S, {
    mode: 'home', hostView: 'lobby', conn: 'offline', host: null, invite: null,
    me: null, view: null, card: null, hostOnline: true, hostAwaySince: 0, invalid: false, searchSlow: false,
  });
}

export {
  appInvite, castRuling, castVote, forgetRoom, myTargets, openSeats, parseInvite, passJudge,
  playerJoin, playerLeave, playerOpen, rememberRoom, resetSession, sendHello, submitGuess,
  submitWord, suggestWord, votedIds,
};
