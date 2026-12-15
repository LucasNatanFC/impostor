// Impostor — jogo de roda. Um celular cria a sala e mostra o QR code; cada pessoa
// escaneia e entra. A cada rodada o celular do anfitrião sorteia a palavra e o(s)
// impostor(es) e manda uma carta secreta para cada um, inclusive para ele mesmo.

import {
  seal, unseal, newRoomKey, importRoomKey,
  newKeyPair, deriveShared, randomId, randInt, shuffle,
} from './net.js';
import { openRoom, isKnownServer, SUPABASE_SERVER } from './transport.js';
import { CATEGORIES, ALL, LEVELS, DEFAULT_LEVEL, GROUPS, poolFor, labelFor, levelOf, isAdultCat, shownCatId, chosenCats, catSetting, selOf } from './words.js';
import { pairsFor, pairKey } from './pairs.js';
import { drawFresh, deviceMemo } from './draw.js';
import {
  asList, joinNames, tally, normalize, guessMatches, guessersFor, outcome, verdictText, scoreboard, awards, POINTS,
} from './rules.js';
import qrcode from './vendor/qrcode.js';
import * as L from './local.js';
import { isNative, guestOnlySite, siteBase, vibrate, share, launchInvite, onInvite, followSystemBars, platform, onBackButton, exitApp, holdRoom, playAgeRange } from './native.js';
import { createMetrics } from './metrics.js';
import { createMonetize, freeTier, createGuestAdTracker } from './monetize.js';
import { createFirebase } from './firebase.js';
import { SUPABASE, APP_VERSION, PLAY_URL } from './config.js';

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

// Palavras que já saíram neste celular (em qualquer sala ou partida), pra não repetir entre uma e outra.
const seenWords = deviceMemo((k) => store.get(k), (k, v) => store.set(k, v));
// Última escolha de temas: a próxima sala ou partida começa com ela.
const TEMAS_KEY = 'migue:temas';
const savedThemes = () => {
  // Tema que era liberado por vídeo e voltou a trancar fica de fora (os outros continuam).
  const ids = (chosenCats(store.get(TEMAS_KEY)) || []).filter((id) => !money.locked('cat', id));
  // O antigo tema Festa +18 guardado já volta como Festa (chosenCats troca o id).
  return catSetting(ids.length ? ids : ALL.id);
};

// ---------- estado ----------

// Eventos de uso e configuração remota. Nos testes com broker local fica desligado.
const metrics = createMetrics({
  url: testBroker ? '' : SUPABASE.url,
  key: testBroker ? '' : SUPABASE.key,
  platform: platform(),
  version: APP_VERSION,
  // Menos de 13 anos (resposta do app): estatísticas de uso não saem do celular.
  blocked: () => store.get(AGE_KEY) === 'menos13',
});
const track = (event, props) => { try { metrics.track(event, props); } catch { /* nunca trava o jogo */ } };

// Firebase (Crashlytics e Analytics): só no app Android. Erros de JavaScript viram relatório "não fatal".
const firebase = createFirebase({
  plugins: () => globalThis.Capacitor?.Plugins || {},
  native: () => isNative() && platform() === 'android',
  statsOn: metrics.isOn(),
});
firebase.watchErrors();
const syncFirebase = () => { try { firebase.sync({ age: store.get(AGE_KEY), statsOn: metrics.isOn() }); } catch { /* nunca trava o jogo */ } };
syncFirebase(); // já na abertura: quem desligou as estatísticas não manda nada, nem antes da pergunta de idade

// Anúncios e compra única: só no app nativo (no site e nos testes não faz nada).
const money = createMonetize({
  plugins: () => globalThis.Capacitor?.Plugins || {},
  // Só Android na v1: o iPhone ainda não tem o ID do AdMob nem a chave da loja configurados.
  native: () => isNative() && platform() === 'android',
  getConfig: () => S.config,
  // Temas da tela, na ordem do rodízio do tema grátis da semana (os do grátis ficam de fora lá dentro).
  themes: () => CATEGORIES.filter((c) => !c.adult).map((c) => c.id),
  track,
  age: () => store.get(AGE_KEY),
  // A loja avisou sozinha que a compra mudou (Pix compensou, reembolso): atualiza a tela e a sala.
  onPremium: (on) => {
    if (on) toast('Pronto! O Migué Completo está ativo neste celular.');
    if (S.mode === 'host') schedulePublish();
    render();
  },
  // Altura do banner (fica por cima da página, embaixo): a página e a barra de botões sobem esse tanto.
  onBanner: (h) => document.documentElement.style.setProperty('--ad-banner', `${Math.round(h) || 0}px`),
});

// Palavras de bebida (dentro do tema Festa): só no app Android, pra quem a Google Play informa ter 18 anos
// ou mais e que também respondeu 18 ou mais na nossa pergunta. Sem resposta da Play, ou com erro, ficam de fora.
// Numa sala com QR, todos que estão na sala também precisam estar no app com 18+ pela Play: quem entra pelo
// site (sem idade da Play) faz a sala inteira jogar o Festa sem bebida. No navegador nunca aparecem.
let playAdult = false;
const adultOk = () => isNative() && platform() === 'android' && playAdult && store.get(AGE_KEY) === '18mais';
const roomAdult = (H) => adultOk() && H.players.every((p) => p.id === H.id || p.adult === true);
const drinkOk = () => (S.mode === 'host' ? !!S.host && roomAdult(S.host) : S.mode === 'local' ? adultOk() : false);
// Temas na tela: as listas +18 nunca aparecem como tema (entram dentro do Festa).
const shownCats = () => CATEGORIES.filter((c) => !c.adult);
// Temas que o "Tudo" pode sortear: sempre uma lista, pra o tema +18 só entrar quando a idade deixa.
const allowedCats = () => {
  const ids = [...shownCats().map((c) => c.id), ...(drinkOk() ? CATEGORIES.filter((c) => c.adult).map((c) => c.id) : [])];
  return money.allowedCats(ids) ?? ids;
};

const S = {
  // Configuração nova (preço, promoção, o que é grátis) redesenha a tela na hora.
  config: metrics.config((cfg) => { S.config = cfg; render(); }),
  mode: 'home', //       'home' | 'host' | 'player'
  hostView: 'lobby', //  anfitrião: 'lobby' (QR e ajustes) | 'round'
  conn: 'offline', //    'connecting' | 'online' | 'offline'
  host: null, //         sessão do anfitrião (fica salva no aparelho)
  invite: null, //       convite aberto pelo jogador
  me: null, //           identidade do jogador nesta sala (fica salva)
  view: null, //         último estado da sala recebido do anfitrião
  card: null, //         carta do jogador na rodada atual
  hostOnline: true,
  hostAwaySince: 0, //  jogador: quando o anfitrião sumiu (0 = está na sala)
  invalid: false,
  local: null, //        num celular só: a partida (fica salva no aparelho)
  localView: 'setup', // num celular só: 'setup' (roda e opções) | 'game'
  localReady: false, //  a pessoa da vez já confirmou que está com o celular
  localPick: [], //      nomes marcados na votação de quem está com o celular
  ageAsk: false, //      primeira abertura do app: pergunta a faixa de idade antes de tudo
  searchSlow: false, //  convite aberto e a sala não respondeu em ROOM_SEARCH_MS
};

let net = null; //       transporte da sala (transport.js)
let roomKey = null; //   chave AES da sala
let session = null; //   id desta conexão do anfitrião
const shared = new Map(); // anfitrião: id do jogador -> { pub, key }
let hostKey = null; //   jogador: chave compartilhada com o anfitrião
let hostPubSeen = null;
const guestAds = createGuestAdTracker();
const BREAK_MIN_MS = 8000; // intervalo mínimo de anúncio antes da rodada (o dos convidados pode durar mais que o do anfitrião)
const BREAK_MAX_MS = 35_000; // no máximo isso esperando o anúncio de um convidado fechar
const brkGuests = new Map(); // anfitrião: convidado -> número do intervalo em que o anúncio dele está aberto
let pendingCard = null;
let lastHello = 0;
const cid = randomId(6); // id desta aba (separa avisos de queda antigos dos novos)

const setConn = (status) => {
  S.conn = status;
  renderBanner();
};

// ================================================================
// Anfitrião
// ================================================================

const saveHost = () => S.host && store.set(HOST_KEY, S.host);

async function hostCreate(name) {
  if (guestOnlySite()) return render();
  const kp = await newKeyPair();
  const id = randomId(10);
  S.host = {
    v: 1,
    created: Date.now(),
    room: randomId(12),
    key: newRoomKey(),
    broker: testBroker || null,
    id,
    name,
    kp,
    seq: 0,
    players: [{ id, name, pub: kp.pub, on: true, c: 0 }],
    kicked: [],
    settings: { ...savedThemes(), level: DEFAULT_LEVEL, impostors: 1, hint: true, similar: false, timer: 0 },
    used: [],
    round: null,
    history: [], //  rodadas reveladas, pro placar
    names: { [id]: name },
  };
  store.set(NAME_KEY, name);
  saveHost();
  track('mode_select', { mode: 'qr' });
  track('room_create', {});
  S.mode = 'host';
  S.hostView = 'lobby';
  await hostConnect();
}

async function hostConnect() {
  const H = S.host;
  roomKey = await importRoomKey(H.key);
  session = randomId(6);
  const farewell = await seal(roomKey, { t: 'host', on: false, hs: session });
  holdRoom(true);
  render();
  const tr = await openRoom({
    room: H.room,
    role: 'host',
    server: H.broker,
    farewell,
    onReady: hostOnConnect,
    onMessage: hostOnMessage,
    onStatus: setConn,
  });
  net = tr;
  if (H.broker == null) {
    H.broker = tr.server;
    saveHost();
  }
  render();
}

async function hostOnConnect(tr) {
  net = tr;
  tr.send('host', await seal(roomKey, { t: 'host', on: true, hs: session }));
  await publishState();
  if (S.host.round) for (const id of S.host.round.participants) await publishCard(id);
}

let pubTimer = null;
function schedulePublish() {
  clearTimeout(pubTimer);
  pubTimer = setTimeout(publishState, 120);
}

async function publishState() {
  clearTimeout(pubTimer);
  const H = S.host;
  if (!H || !net) return;
  H.seq += 1;
  for (const p of H.players) if (!Number.isInteger(p.c)) p.c = nextColor(H.players); // salas antigas
  saveHost();
  const r = H.round;
  const state = {
    t: 'state',
    seq: H.seq,
    hs: session,
    host: { id: H.id, name: H.name, pub: H.kp.pub },
    players: H.players.map((p) => ({ id: p.id, name: p.name, on: p.id === H.id || p.on, c: p.c })),
    kicked: H.kicked,
    ...(H.moved?.length ? { moved: H.moved } : {}),
    // Anfitrião no app sem o Completo: quem entra pelo app também vê anúncio.
    // Com o Completo (ou anfitrião no navegador) a sala fica sem anúncio pra todos.
    ...(money.available() && !money.isPremium() ? { ads: true } : {}),
    // Intervalo de anúncio do anfitrião antes da rodada brk: os convidados do app veem o deles agora,
    // com a sala parada, e não por cima da rodada seguinte.
    ...(H.brk ? { brk: H.brk } : {}),
    // Sala grátis passou do limite e ainda não foi liberada: os convidados veem que é isso que falta.
    ...(money.qrLocked(H.players.length) && (!r || r.phase === 'reveal') ? { limit: money.qrMax() } : {}),
    cat: H.settings.cat,
    // Vários temas: a lista vai junto (quem tem versão antiga do app lê só `cat`, que fica "tudo").
    ...(H.settings.cats ? { cats: H.settings.cats } : {}),
    level: levelOf(H.settings.level),
    hint: !!H.settings.hint && !similarOn(H),
    similar: similarOn(H),
    score: scoreFor(H),
    // Durante a rodada o estado não diz quem é o impostor nem qual é a palavra.
    // Na votação diz só QUEM já votou (e qual versão do voto chegou); os votos aparecem na revelação.
    round: r && {
      n: r.n,
      participants: r.participants,
      first: r.first,
      phase: r.phase,
      ...(r.judge ? { judge: r.judge, draw: r.draw } : {}),
      ...(r.similar ? { similar: true } : {}),
      ...(r.timer ? { timer: r.timer, timerEnds: r.timerEnds || null } : {}),
      // Quantos impostores tem a rodada (não quem): com 2 ou mais, cada um vota em até esse número.
      ...(r.phase === 'playing' || r.phase === 'voting' ? { imps: r.impostors.length } : {}),
      ...(r.phase === 'voting'
        ? {
          voted: Object.fromEntries(Object.entries(r.vseq || {}).filter(([id]) => asList(r.votes?.[id]).length)),
          acks: { ...(r.vseq || {}) }, // última versão do voto que chegou de cada um (inclui quem desmarcou tudo)
        }
        : {}),
      // Palpite: já dá pra saber quem era o impostor e os votos, mas a palavra continua escondida
      // (e os chutes também, pra um impostor não copiar o do outro).
      ...(r.phase === 'guess'
        ? {
          impostors: r.impostors, votes: r.votes || {}, noVote: !!r.noVote, guessers: r.guessers,
          guessed: Object.keys(r.guesses || {}),
        }
        : {}),
      ...(r.phase === 'reveal'
        ? {
          impostors: r.impostors, word: r.word, impWord: r.impWord || null, cat: r.cat, votes: r.votes || {},
          noVote: !!r.noVote, guessers: r.guessers || [], guesses: r.guesses || {}, rulings: r.rulings || {},
        }
        : {}),
    },
  };
  net.send('state', await seal(roomKey, state));
}

async function sharedFor(p) {
  const cached = shared.get(p.id);
  if (cached && cached.pub === p.pub) return cached.key;
  const key = await deriveShared(S.host.kp.priv, p.pub);
  shared.set(p.id, { pub: p.pub, key });
  return key;
}

function cardFor(id) {
  const r = S.host.round;
  if (!r || r.phase === 'choosing') return null;
  // O juiz fica de fora da rodada e sabe tudo: a palavra e quem é o impostor.
  if (r.judge === id) return { t: 'card', n: r.n, role: 'judge', word: r.word, impWord: r.impWord || null, impostors: r.impostors };
  // Palavra parecida: a carta do impostor é igual à dos outros, só que com a outra palavra.
  if (r.similar && r.impostors.includes(id)) return { t: 'card', n: r.n, role: 'civil', word: r.impWord };
  if (r.impostors.includes(id)) {
    return { t: 'card', n: r.n, role: 'impostor', multi: r.impostors.length > 1, hint: r.hint };
  }
  return { t: 'card', n: r.n, role: 'civil', word: r.word };
}

// Quem caiu e voltou com outra identidade assume o lugar antigo, se ele está sem conexão:
// mesma carta, mesmos votos e mesmos pontos. Só vale pra quem está na rodada em andamento.
function seatFor(seat) {
  const H = S.host;
  const r = H.round;
  const old = H.players.find((x) => x.id === seat && x.id !== H.id);
  if (!old || old.on || !r || r.phase === 'reveal' || !r.participants.includes(old.id)) return null;
  return old;
}

// Troca o id antigo pelo novo só nos campos que guardam ids (nunca em nomes, palavras ou palpites).
function swapId(x, from, to) {
  if (Array.isArray(x)) return x.map((v) => swapId(v, from, to));
  if (x && typeof x === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(x)) out[k === from ? to : k] = swapId(v, from, to);
    return out;
  }
  return x === from ? to : x;
}

const ID_FIELDS = ['participants', 'impostors', 'judge', 'first', 'votes', 'vseq', 'noVote', 'guessers', 'guesses', 'guessed', 'rulings'];
function swapRound(r, from, to) {
  if (!r) return;
  for (const k of ID_FIELDS) if (k in r) r[k] = swapId(r[k], from, to);
}

function takeSeat(m) {
  const H = S.host;
  const old = seatFor(m.seat);
  if (!old || H.players.some((x) => x.id === m.id)) return null;
  const from = old.id;
  const to = m.id;
  // Mexe no mesmo objeto da rodada (quem já tem uma referência a ele continua certo).
  swapRound(H.round, from, to);
  // O aparelho novo recomeça a contagem dos votos do zero: sem isso, o voto novo dele
  // pareceria "antigo" e seria ignorado.
  if (H.round.vseq) delete H.round.vseq[to];
  for (const h of H.history || []) swapRound(h, from, to);
  if (H.names && from in H.names) { H.names[to] = H.names[from]; delete H.names[from]; }
  if (Array.isArray(H.judged)) H.judged = H.judged.map((x) => (x === from ? to : x));
  shared.delete(from);
  old.id = to;
  // O celular antigo (se ainda estiver aberto) não entra de novo sozinho como pessoa nova duplicada.
  H.moved = [...(H.moved || []).filter((x) => x !== from), from].slice(-30);
  toast(`${old.name} voltou pra rodada.`);
  return old;
}

// Antes de alguém pegar o lugar de quem caiu, quem criou a sala confirma (quem tem o link
// não consegue ver a carta de outra pessoa sem a roda saber).
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const seatAsks = new Map(); // id do lugar -> { id: novo id, ok: null | true | false, m: último hello }
async function askSeat(m) {
  if (!seatFor(m.seat)) return;
  seatAsks.set(m.seat, { id: m.id, ok: null, m });
  // Espera outra folha do anfitrião fechar (confirmações, menu): um pedido por vez.
  while (dlg.open || [...seatAsks.values()].some((a) => a.showing)) {
    await sleep(700);
    if (!S.host || !seatFor(m.seat) || seatAsks.get(m.seat)?.id !== m.id) return void seatAsks.delete(m.seat);
  }
  const a = seatAsks.get(m.seat);
  const old = seatFor(m.seat);
  if (!a || !old) return void seatAsks.delete(m.seat);
  a.showing = true;
  buzz(40);
  // Se quem caiu voltar pelo próprio celular enquanto a folha está aberta, ela fecha sozinha.
  const watch = setInterval(() => { if (!S.host || !seatFor(m.seat)) closeSheet?.(null); }, 1000);
  const ret = await sheet(`
    <h2 class="sheet-title">${esc(old.name)} quer voltar pra rodada</h2>
    <p>Pediu pra voltar por outro celular, com a mesma carta. Se não for ${esc(old.name)}, toque em Não: entra como pessoa nova na próxima rodada.</p>
    <div class="stack">
      <button class="btn btn-primary" type="button" data-ret="yes">Deixar voltar</button>
      <button class="link link--paper" type="button" data-ret="no">Não</button>
    </div>`);
  clearInterval(watch);
  a.showing = false;
  if (seatAsks.get(m.seat) !== a) return;
  if (!S.host || !seatFor(m.seat)) return void seatAsks.delete(m.seat);
  if (ret === null) {
    // Fechou sem responder (toque fora, voltar): pergunta de novo daqui a pouco.
    seatAsks.delete(m.seat);
    setTimeout(() => { if (S.host && seatFor(m.seat) && !seatAsks.has(m.seat)) hostHello(a.m); }, 15_000);
    return;
  }
  a.ok = ret === 'yes';
  await hostHello(a.m);
}

async function publishCard(id) {
  const H = S.host;
  if (!H?.round || H.round.phase === 'choosing' || id === H.id || !net) return;
  const p = H.players.find((x) => x.id === id);
  if (!p) return;
  net.send('card', await seal(await sharedFor(p), cardFor(id)), { to: id });
}

// Alguém entrou ou voltou pra sala (também chamado de novo depois que o anfitrião confirma a volta).
async function hostHello(m) {
  const H = S.host;
  if (!H) return;
  if (H.kicked.includes(m.id)) {
    if (!m.rejoin) return schedulePublish();
    H.kicked = H.kicked.filter((x) => x !== m.id);
  }
  // Celular antigo de quem voltou por outro: só entra de novo (como pessoa nova) se pedir.
  if (H.moved?.includes(m.id)) {
    // Pedir pra entrar de novo ou escolher um lugar vago (ainda vago) é pedido explícito; o hello automático, não.
    if (!m.rejoin && !(typeof m.seat === 'string' && seatFor(m.seat))) return schedulePublish();
    H.moved = H.moved.filter((x) => x !== m.id);
  }
  const name = cleanName(m.name) || 'Jogador';
  let p = H.players.find((x) => x.id === m.id);
  // Mesmo id com outra chave: não é o aparelho dessa pessoa (quem tem só o link não pega a carta de ninguém).
  // Quem trocou de celular de verdade volta pelo pedido de lugar abaixo, que o anfitrião confirma.
  if (p && p.pub && p.pub !== m.pub) return;
  // Voltando por outro caminho (outro navegador, app reinstalado): pega o lugar que ficou vago.
  if (!p && typeof m.seat === 'string' && seatFor(m.seat)) {
    const a = seatAsks.get(m.seat);
    if (a?.id === m.id) a.m = m; // guarda o hello mais novo (se recarregou, a conexão é outra)
    if (a?.id === m.id && a.ok === true) p = takeSeat(m);
    else if (a?.id !== m.id || a.ok === null) {
      if (a?.id !== m.id) askSeat(m); // espera a confirmação (o hello se repete enquanto isso)
      return;
    }
    // Recusado: entra como pessoa nova.
  }
  const wasLocked = money.qrLocked(H.players.length);
  const shown = p && p.raw === name && p.name ? p.name : uniqueName(H, m.id, name);
  const adult = m.adult === true;
  if (p) Object.assign(p, { name: shown, raw: name, pub: m.pub, on: true, offAt: 0, cid: m.cid, adult });
  else H.players.push((p = { id: m.id, name: shown, raw: name, pub: m.pub, on: true, cid: m.cid, c: nextColor(H.players), adult }));
  if (!wasLocked && money.qrLocked(H.players.length)) {
    toast(`${shown} entrou e a sala passou do limite grátis de ${money.qrMax()} pessoas.`);
    buzz(40);
  }
  H.names ??= {};
  H.names[m.id] = shown;
  saveHost();
  if (H.round?.participants.includes(m.id)) await publishCard(m.id);
  schedulePublish();
  render();
}

async function hostOnMessage(kind, text) {
  if (kind !== 'inbox' || !text) return;
  let m;
  try { m = await unseal(roomKey, text); } catch { return; }
  const H = S.host;
  if (!H || typeof m?.id !== 'string' || m.id === H.id) return;

  if (m.t === 'hello' && typeof m.pub === 'string') {
    await hostHello(m);
  } else if (m.t === 'off') {
    const p = H.players.find((x) => x.id === m.id);
    // Ignora aviso de queda de uma aba antiga quando a pessoa já voltou por outra.
    if (p && p.on && (!m.cid || !p.cid || m.cid === p.cid)) {
      p.on = false;
      p.offAt = Date.now();
      saveHost();
      schedulePublish();
      render();
      // Quem cai no meio da rodada: depois de uns segundos sem voltar, o anfitrião fica sabendo
      // e sabe como trazer a pessoa de volta (convite + tocar no nome).
      const id = p.id;
      setTimeout(() => {
        const q = S.host?.players.find((x) => x.id === id);
        const r = S.host?.round;
        if (q && !q.on && r && r.phase !== 'reveal' && r.participants.includes(id)) {
          toast(`${q.name} caiu da rodada. Pra voltar, é só abrir o convite de novo e tocar no nome.`);
        }
      }, 10_000);
    }
  } else if (m.t === 'brk') {
    // Convidado avisando que o anúncio dele do intervalo abriu (on) ou fechou.
    if (Number.isInteger(m.n) && m.n === H.brk && m.on === true) brkGuests.set(m.id, m.n);
    else brkGuests.delete(m.id);
  } else if (m.t === 'bye') {
    // Só sai da roda quem prova que é a pessoa (caixa com a chave só dela e do anfitrião).
    // Sem prova (versão antiga do site ou mensagem forjada), fica só como "sem conexão".
    const p = H.players.find((x) => x.id === m.id);
    if (!p) return;
    let ok = false;
    if (typeof m.box === 'string') {
      try {
        const b = await unseal(await sharedFor(p), m.box);
        // A caixa leva o id da aba: um "tchau" antigo reenviado não tira quem já voltou por outra aba.
        ok = b?.t === 'bye' && !!b.cid && b.cid === p.cid;
      } catch {}
    }
    if (ok) removePlayer(m.id, false);
    else if (p.on) {
      p.on = false;
      p.offAt = Date.now();
      saveHost();
      schedulePublish();
      render();
    }
  } else if (m.t === 'vote' && typeof m.box === 'string') {
    const r = H.round;
    const p = H.players.find((x) => x.id === m.id);
    if (r?.phase !== 'voting' || !p || !r.participants.includes(m.id) || m.id === r.judge) return;
    // O voto vem cifrado com a chave só nossa e do jogador: ninguém mais lê antes da revelação.
    let v;
    try { v = await unseal(await sharedFor(p), m.box); } catch { return; }
    if (v?.n !== r.n) return;
    const targets = [...new Set(Array.isArray(v.targets) ? v.targets : asList(v.target))];
    const valid = (t) => t !== m.id && t !== r.judge && r.participants.includes(t);
    if (targets.length > voteLimit(r) || !targets.every(valid)) return;
    const seq = Number.isFinite(v.seq) ? v.seq : 0;
    r.vseq ??= {};
    if (seq < (r.vseq[m.id] ?? -1)) return; // voto antigo que chegou atrasado
    if (JSON.stringify(asList(r.votes[m.id])) !== JSON.stringify(targets) || r.vseq[m.id] !== seq) {
      if (targets.length) r.votes[m.id] = targets;
      else delete r.votes[m.id];
      r.vseq[m.id] = seq;
      saveHost();
      render();
    }
    schedulePublish();
  } else if (m.t === 'word' && typeof m.box === 'string') {
    const r = H.round;
    const p = H.players.find((x) => x.id === m.id);
    if (r?.phase !== 'choosing' || r.judge !== m.id || !p) return;
    // A palavra do juiz também vem cifrada só pra nós.
    let w;
    try { w = await unseal(await sharedFor(p), m.box); } catch { return; }
    if (w?.n !== r.n || w.draw !== r.draw) return;
    const word = cleanWord(w.word);
    if (word) await finishChoosing(word, cleanWord(w.hint, 24), cleanWord(w.impWord));
  } else if (m.t === 'pass') {
    const r = H.round;
    if (r?.phase === 'choosing' && r.judge === m.id && m.n === r.n && m.draw === r.draw) await redrawJudge();
  } else if ((m.t === 'guess' || m.t === 'rule') && typeof m.box === 'string') {
    // Palpite do impostor e decisão do juiz ("valeu"/"não valeu"): cifrados só pra nós, como o voto.
    // (Versões antigas ainda mandam 'tip', o voto na melhor dica, que saiu do jogo: é ignorado.)
    const r = H.round;
    const p = H.players.find((x) => x.id === m.id);
    if (!r || !p) return;
    let v;
    try { v = await unseal(await sharedFor(p), m.box); } catch { return; }
    if (v?.n !== r.n) return;
    if (m.t === 'guess') await takeGuess(m.id, v.text);
    else if (m.t === 'rule' && m.id === r.judge) await ruleGuess(v.target, v.ok);
  }
}

async function removePlayer(id, kick) {
  const H = S.host;
  if (!H || id === H.id) return;
  H.players = H.players.filter((p) => p.id !== id);
  if (kick && !H.kicked.includes(id)) H.kicked.push(id);
  if (H.round?.votes) delete H.round.votes[id];
  if (H.round?.vseq) delete H.round.vseq[id];
  net?.send('card', '', { to: id });
  saveHost();
  // Saiu justo quem ia escolher a palavra: sorteia outro juiz.
  if (H.round?.phase === 'choosing' && H.round.judge === id) await redrawJudge();
  // Saiu quem faltava chutar: mostra a palavra.
  else if (!(await maybeFinishGuess())) await publishState();
  render();
}

function setSetting(key, value) {
  if (S.mode === 'local') return localSetting(key, value);
  const H = S.host;
  if (!H) return;
  if (key === 'impostors') value = Math.max(1, Math.min(maxImpFor(H), value));
  if (key === 'timer') value = L.TIMERS.includes(value) ? value : 0;
  if (key === 'cats') Object.assign(H.settings, catSetting(value));
  else H.settings[key] = value;
  saveHost();
  schedulePublish();
  render();
}

// Sorteia o juiz em rodízio: ninguém repete até todo mundo ter sido juiz uma vez.
function drawJudge(exclude = []) {
  const H = S.host;
  H.judged ??= [];
  const ids = rolePool(H, activeIds(H).filter((id) => !exclude.includes(id)));
  if (!ids.length) return null;
  let fresh = ids.filter((id) => !H.judged.includes(id));
  if (!fresh.length) {
    const last = H.judged.at(-1);
    H.judged = [];
    fresh = ids.length > 1 ? ids.filter((id) => id !== last) : ids;
  }
  const id = fresh[randInt(fresh.length)];
  H.judged.push(id);
  return id;
}

// Modo juiz: a rodada começa sem palavra, esperando o juiz escrever.
async function startChoosing() {
  const H = S.host;
  archiveRound();
  H.round = {
    n: (H.round?.n ?? 0) + 1,
    participants: activeIds(H),
    judge: drawJudge(),
    draw: 1,
    impostors: [],
    word: null,
    cat: null,
    hint: null,
    first: null,
    phase: 'choosing',
    at: Date.now(),
  };
  saveHost();
  await publishState();
  S.hostView = 'round';
  buzz(60);
  render();
}

async function redrawJudge() {
  const H = S.host;
  const r = H?.round;
  if (r?.phase !== 'choosing') return;
  H.judged = (H.judged || []).filter((id) => id !== r.judge); // quem passou a vez continua na fila
  const next = drawJudge([r.judge]);
  if (next) {
    r.judge = next;
    r.draw += 1;
    r.participants = activeIds(H);
    saveHost();
  }
  await publishState();
  render();
}

// O juiz mandou a palavra: sorteia o impostor entre os outros e distribui as cartas.
async function finishChoosing(word, hint, impWord) {
  const H = S.host;
  const r = H?.round;
  if (r?.phase !== 'choosing' || !word) return;
  // Palavra parecida: o juiz escreve as duas. Sem a segunda (ou igual à primeira), vira rodada clássica.
  const similar = similarOn(H) && !!impWord && normalize(impWord) !== normalize(word);
  // Inclui quem chegou enquanto o juiz escrevia; quem caiu fica pra próxima. O juiz sempre está.
  let participants = [...new Set([...activeIds(H), r.judge])];
  // Se a tela de alguns apagou enquanto o juiz escrevia e a roda ficou pequena demais,
  // mantém quem estava na escolha: a carta chega quando a pessoa voltar.
  if (participants.length < minPlayers(H)) {
    const still = r.participants.filter((id) => H.players.some((p) => p.id === id));
    participants = [...new Set([...participants, ...still])];
  }
  const players = participants.filter((id) => id !== r.judge);
  if (!players.length) return;
  const nImp = Math.max(1, Math.min(H.settings.impostors, maxImpostors(players.length)));
  Object.assign(r, {
    participants,
    impostors: shuffle(rolePool(H, players)).slice(0, nImp),
    word,
    impWord: similar ? impWord : null,
    similar,
    hint: H.settings.hint && !similar ? hint || null : null,
    first: rolePool(H, players)[randInt(rolePool(H, players).length)],
    phase: 'playing',
    at: Date.now(),
  });
  saveHost();
  for (const id of participants) await publishCard(id);
  await publishState();
  buzz(60);
  render();
}

// Uma rodada começando por vez: no intervalo de anúncio a tela do anfitrião volta antes da rodada
// começar, e um segundo toque em Começar não pode sortear outra rodada por cima.
let roundStarting = false;
async function startRound() {
  if (roundStarting) return;
  roundStarting = true;
  try { await startRoundNow(); } finally { roundStarting = false; }
}

async function startRoundNow() {
  const H = S.host;
  if (!H || H.players.length < minPlayers(H)) return;
  if (activeIds(H).length < minPlayers(H)) {
    toast(`Só ${activeIds(H).length} conectados. A rodada precisa de pelo menos ${minPlayers(H)}: quem caiu pode abrir o convite de novo.`);
    return render();
  }
  if (!freeCheck(H.settings, (k, v) => { if (k === 'cats') Object.assign(H.settings, catSetting(v)); else H.settings[k] = v; saveHost(); schedulePublish(); })) return render();
  if (money.qrLocked(H.players.length) && !(await unlockQr(H.players.length))) return render();
  // Quando o anúncio do anfitrião abre na tela, a roda fica sabendo do intervalo (brk) e os convidados
  // do app veem o deles. A rodada só começa depois de um intervalo mínimo, pra não começar por cima.
  let adShown = false;
  let brkAt = 0;
  try {
    adShown = await money.beforeRound('qr', {
      onShow: async () => {
        if (S.host !== H) return;
        H.brk = (H.round?.n ?? 0) + 1;
        brkAt = Date.now();
        await publishState();
      },
    });
  } finally {
    if (brkAt) await sleep(Math.max(0, BREAK_MIN_MS - (Date.now() - brkAt)));
    // Convidado com anúncio aberto: a rodada espera ele fechar (com um limite), pra carta não chegar por baixo.
    if (brkAt) {
      const n = H.brk;
      const open = () => [...brkGuests].some(([id, b]) => b === n && H.players.some((p) => p.id === id && p.on));
      if (open()) {
        const who = [...brkGuests].filter(([, b]) => b === n).map(([id]) => H.players.find((p) => p.id === id && p.on)?.name).filter(Boolean);
        if (who.length) toast(`Esperando ${joinNames(who)} fechar o anúncio…`);
      }
      while (open() && Date.now() - brkAt < BREAK_MAX_MS && S.host === H) await sleep(500);
      brkGuests.clear();
    }
    if (H.brk) {
      delete H.brk;
      if (S.host === H) schedulePublish();
    }
  }
  if (S.host !== H) return render();
  if (adShown && money.takeNudge()) await nudgeOffer();
  if (!S.host) return render();
  if (activeIds(S.host).length < minPlayers(S.host)) {
    toast(`Só ${activeIds(S.host).length} conectados. A rodada precisa de pelo menos ${minPlayers(S.host)}: quem caiu pode abrir o convite de novo.`);
    return render();
  }
  track('round_start', roundProps('qr', H.players.length, H.settings));
  if (judgeOn(H)) return startChoosing();
  archiveRound();
  const participants = activeIds(H);
  const nImp = Math.max(1, Math.min(H.settings.impostors, maxImpostors(participants.length)));

  let word;
  let impWord = null;
  let cat;
  const lv = levelOf(H.settings.level);
  if (similarOn(H)) {
    // Palavra parecida: sorteia um par sem repetir (nem na sala nem neste celular) e o lado de cada um.
    H.usedPairs ??= [];
    const pick = drawFresh(pairsFor(selOf(H.settings), lv, allowedCats()), (x) => pairKey(x.pair), H.usedPairs, randInt, seenWords, `p|${lv}|`);
    const flip = randInt(2);
    [word, impWord] = [pick.pair[flip], pick.pair[1 - flip]];
    cat = pick.cat;
  } else {
    // Palavra sem repetir até acabarem as dos temas e do nível, nesta sala e nas anteriores deste celular.
    H.used ??= [];
    const pick = drawFresh(poolFor(selOf(H.settings), lv, allowedCats()), (w) => w.word, H.used, randInt, seenWords, `${lv}|`);
    word = pick.word;
    cat = pick.cat;
  }

  H.round = {
    n: (H.round?.n ?? 0) + 1,
    participants,
    impostors: shuffle(rolePool(H, participants)).slice(0, nImp),
    word,
    impWord,
    similar: !!impWord,
    cat,
    hint: H.settings.hint && !impWord ? labelFor(cat) : null,
    first: rolePool(H, participants)[randInt(rolePool(H, participants).length)],
    timer: H.settings.timer || 0,
    phase: 'playing',
    at: Date.now(),
  };
  saveHost();
  // Cartas primeiro, estado depois: quem recebe o aviso da rodada já tem a carta.
  for (const id of participants) await publishCard(id);
  await publishState();
  S.hostView = 'round';
  buzz(60);
  render();
}

async function openVoting() {
  const r = S.host?.round;
  if (r?.phase !== 'playing') return;
  r.phase = 'voting';
  r.votes = {};
  r.vseq = {};
  saveHost();
  await publishState();
  render();
}

// Fim da votação (ou "revelar sem votar"). Se a roda pegou algum impostor, ele chuta a palavra
// antes de ela aparecer. Sem votação no app, todos os impostores podem chutar.
async function revealRound() {
  const r = S.host?.round;
  if (r?.phase !== 'playing' && r?.phase !== 'voting') return;
  r.votes ??= {};
  r.noVote = r.phase === 'playing' || !Object.keys(r.votes).length;
  Object.assign(r, { guesses: {}, rulings: {} });
  r.guessers = guessersFor(r);
  r.phase = r.guessers.length ? 'guess' : 'reveal';
  saveHost();
  await publishState();
  buzz(60);
  render();
}

// Chute de um impostor (uma chance só). Quando todo mundo que podia chutar chutou, mostra a palavra.
async function takeGuess(id, text) {
  const r = S.host?.round;
  if (r?.phase !== 'guess' || !r.guessers.includes(id) || r.guesses[id]) return;
  const t = cleanWord(text);
  if (!t) return;
  r.guesses[id] = { text: t, ok: guessMatches(t, r.word) };
  saveHost();
  if (!(await maybeFinishGuess())) {
    await publishState();
    render();
  }
}

async function maybeFinishGuess() {
  const H = S.host;
  const r = H?.round;
  if (r?.phase !== 'guess') return false;
  const waiting = r.guessers.filter((id) => H.players.some((p) => p.id === id) && !r.guesses[id]);
  if (waiting.length) return false;
  await showWord();
  return true;
}

// Mostra a palavra (também serve pra pular o palpite de quem não chutou).
async function showWord() {
  const r = S.host?.round;
  if (r?.phase !== 'guess') return;
  r.phase = 'reveal';
  trackEnd('qr', r);
  saveHost();
  await publishState();
  buzz(60);
  render();
}

// "Valeu" / "não valeu" pro palpite, decidido pelo anfitrião ou pelo juiz com a palavra já na tela.
async function ruleGuess(target, ok) {
  const r = S.host?.round;
  if (r?.phase !== 'reveal' || !r.guesses?.[target] || typeof ok !== 'boolean') return;
  r.rulings ??= {};
  r.rulings[target] = ok;
  saveHost();
  await publishState();
  render();
}


// ---------- placar ----------

// Guarda a rodada revelada no histórico antes de começar a próxima.
function archiveRound() {
  const H = S.host;
  const r = H.round;
  if (r?.phase !== 'reveal') return;
  H.history ??= [];
  const { n, participants, judge, impostors, votes, noVote, guessers, guesses, rulings } = r;
  H.history.push({ n, participants, judge, impostors, votes, noVote, guessers, guesses, rulings });
}

function scoreFor(H) {
  const from = H.scoreFrom ?? 0;
  const done = (H.history || []).filter((x) => x.n > from);
  const cur = H.round?.phase === 'reveal' && H.round.n > from ? [H.round] : [];
  const all = [...done, ...cur];
  if (!all.length) return null;
  const { total, stats, last } = scoreboard(all);
  const delta = cur.length ? last : {};
  const nameOf = (id) => H.names?.[id] ?? nameIn(H.players, id);
  const here = new Set(H.players.map((p) => p.id));
  const ids = new Set([...here, ...Object.keys(total)]);
  const rows = [...ids]
    .filter((id) => here.has(id) || total[id])
    .map((id) => ({ id, name: nameOf(id), pts: total[id] || 0, delta: delta[id] || 0, c: colorOf(H.players, id) }))
    .sort((a, b) => b.pts - a.pts || a.name.localeCompare(b.name, 'pt-BR'));
  const aw = awards(stats).map((a) => ({ title: a.title, desc: a.desc, names: a.ids.map(nameOf) }));
  return { rounds: all.length, rows, awards: aw };
}

async function resetScore() {
  const H = S.host;
  if (!H) return;
  H.history = [];
  H.scoreFrom = H.round?.n ?? 0;
  saveHost();
  await publishState();
  render();
}

async function endRoom() {
  const H = S.host;
  if (net?.connected) {
    H.seq += 1;
    const closed = { t: 'state', seq: H.seq, hs: session, closed: true, host: { id: H.id, name: H.name, pub: H.kp.pub } };
    net.send('state', await seal(roomKey, closed));
    for (const p of H.players) net.send('card', '', { to: p.id });
    net.send('host', '');
  }
  await net?.end();
  store.del(HOST_KEY);
  resetSession();
  render();
}

function inviteUrl() {
  const H = S.host;
  const b = typeof H.broker === 'number' ? H.broker : encodeURIComponent(H.broker);
  return `${siteBase()}#r=${H.room}&k=${H.key}&b=${b}`;
}

async function shareInvite() {
  const url = inviteUrl();
  const done = await share({ title: 'Migué', text: 'Bora ver quem dá o migué? Entra na minha sala do Migué, o jogo do impostor:', url });
  if (done !== 'unavailable') return;
  try {
    await navigator.clipboard.writeText(url);
    toast('Link copiado. É só mandar pra galera.');
  } catch {
    window.prompt('Copie o link da sala:', url);
  }
}

// ================================================================
// Jogador
// ================================================================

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
  roomKey = await importRoomKey(S.invite.key);
  net = await openRoom({
    room: S.invite.room,
    role: 'player',
    me: me.id,
    server: S.invite.broker,
    farewell: await seal(roomKey, { t: 'off', id: me.id, cid }),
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
  if (!net || !S.me) return;
  lastHello = Date.now();
  // adult: este celular tem 18+ pela Google Play (o anfitrião só põe bebida no Festa se todos tiverem).
  const hello = { t: 'hello', id: S.me.id, name: S.me.name, pub: S.me.kp.pub, cid, rejoin, ...(adultOk() ? { adult: true } : {}), ...(S.me.seat ? { seat: S.me.seat } : {}) };
  net.send('inbox', await seal(roomKey, hello));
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
  if (cur.includes(target)) return cur.filter((t) => t !== target);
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
  if (!v || r?.phase !== 'voting' || r.n !== v.n || !hostKey || !net) return;
  lastVote = Date.now();
  const box = await seal(hostKey, { n: v.n, targets: asList(v.targets ?? v.target), seq: v.seq });
  net.send('inbox', await seal(roomKey, { t: 'vote', id: S.me.id, box }));
  scheduleRetry();
}

async function sendWord() {
  const w = S.me?.judgeWord;
  if (!wordPending() || !hostKey || !net) return;
  lastWord = Date.now();
  const box = await seal(hostKey, { n: w.n, draw: w.draw, word: w.word, hint: w.hint, impWord: w.impWord });
  net.send('inbox', await seal(roomKey, { t: 'word', id: S.me.id, box }));
  scheduleRetry();
}

// Mensagem cifrada só pro anfitrião (palpite, decisão do juiz).
async function sendSecret(t, payload) {
  if (!hostKey || !net) return;
  const box = await seal(hostKey, payload);
  net.send('inbox', await seal(roomKey, { t, id: S.me.id, box }));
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
  if (r?.phase !== 'choosing' || r.judge !== S.me.id || !net) return;
  net.send('inbox', await seal(roomKey, { t: 'pass', id: S.me.id, n: r.n, draw: r.draw }));
  toast('Pedido enviado. Já vão sortear outro juiz.');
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
    const pool = pairsFor(selOf(src), src?.level, suggestCats(src));
    const pick = pool[randInt(pool.length)];
    const flip = randInt(2);
    word = pick.pair[flip];
    imp.value = pick.pair[1 - flip];
    imp.classList.remove('is-empty');
    cat = pick.cat;
  } else {
    const pool = poolFor(selOf(src), src?.level, suggestCats(src));
    const pick = pool[randInt(pool.length)];
    word = pick.word;
    cat = pick.cat;
  }
  if (input) {
    input.value = word;
    input.classList.remove('is-empty');
  }
  if (theme) theme.value = labelFor(cat);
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
    try { if (net && S.me) net.send('inbox', await seal(roomKey, { t: 'brk', id: S.me.id, n, on })); } catch { /* segue */ }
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
      <p class="muted">Curtiu? No app do Migué você cria a sua sala e chama a galera.</p>
      <a class="btn btn-paper" href="${esc(PLAY_URL)}" target="_blank" rel="noopener" data-invite="${esc(from)}">Baixar o Migué</a>
    </div>`;
}

async function playerOnMessage(kind, text) {
  if (kind === 'state') {
    if (!text) return;
    let st;
    try { st = await unseal(roomKey, text); } catch { return; }
    if (S.view && typeof st.seq === 'number' && st.seq < S.view.seq) return; // mensagem velha
    const prevSession = S.view?.hs;
    const wasOut = !!S.view && !!(S.view.kicked?.includes(S.me.id) || S.view.moved?.includes(S.me.id));
    const phaseKey = (r) => r && `${r.n}:${r.phase}:${r.draw ?? ''}`;
    const prevPhase = phaseKey(S.view?.round);
    S.view = st;
    if (st.host?.pub && st.host.pub !== hostPubSeen) {
      hostKey = await deriveShared(S.me.kp.priv, st.host.pub);
      hostPubSeen = st.host.pub;
      if (pendingCard) await openCard(pendingCard);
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
      if ((!listed || offHere || st.hs !== prevSession) && Date.now() - lastHello > 1500) sendHello();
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
      const h = await unseal(roomKey, text);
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
    if (!hostKey) {
      pendingCard = text;
      return;
    }
    await openCard(text);
  }
}

async function openCard(text) {
  try {
    const c = await unseal(hostKey, text);
    pendingCard = null;
    if (S.card?.n !== c.n) buzz(60);
    S.card = c;
  } catch {
    pendingCard = text;
  }
  render();
}

async function playerLeave(tellHost = true) {
  forgetRoom();
  if (S.me) {
    if (tellHost && S.me.joined && net?.connected) {
      const box = hostKey ? await seal(hostKey, { t: 'bye', cid }) : undefined;
      net.send('inbox', await seal(roomKey, { t: 'bye', id: S.me.id, ...(box ? { box } : {}) }));
    }
    S.me.joined = false;
    saveMe();
  }
  await net?.end();
  history.replaceState(null, '', location.pathname + location.search);
  resetSession();
  render();
}

function resetSession() {
  holdRoom(false);
  net = null;
  roomKey = null;
  session = null;
  shared.clear();
  hostKey = null;
  hostPubSeen = null;
  pendingCard = null;
  clearTimeout(retryTimer);
  Object.assign(S, {
    mode: 'home', hostView: 'lobby', conn: 'offline', host: null, invite: null,
    me: null, view: null, card: null, hostOnline: true, hostAwaySince: 0, invalid: false, searchSlow: false,
  });
}

// ================================================================
// Num celular só (sem internet)
// ================================================================

const LOCAL_KEY = 'impostor:celular-so';
const saveLocal = () => {
  if (!S.local) return;
  S.local.touched = Date.now();
  store.set(LOCAL_KEY, S.local);
};
// Quem está com o celular já confirmou que é a pessoa da vez (a tela de "passe para"
// esconde a carta e o voto até ela tocar em "Sou eu").
const localFor = () => ({ r: S.local?.round, who: L.holder(S.local?.round) });

function localOpen() {
  if (guestOnlySite()) return render();
  const saved = store.get(LOCAL_KEY);
  let G = saved?.kind === 'local' && Array.isArray(saved.players) ? saved : null;
  if (!G) {
    G = L.newGame([], savedThemes());
    const me = cleanName(store.get(NAME_KEY));
    if (me) L.addPlayer(G, me);
  }
  Object.assign(S, { mode: 'local', local: G, localReady: false, localPick: [], localView: L.busy(G) ? 'game' : 'setup' });
  saveLocal();
  keepAwake();
  render();
}

function localExit(forget) {
  if (forget) store.del(LOCAL_KEY);
  else saveLocal();
  Object.assign(S, { mode: 'home', local: null, localReady: false, localPick: [] });
  render();
}

function localStep(fn) {
  const before = S.local?.round?.phase;
  const ok = fn();
  if (ok === false) return;
  const r = S.local?.round;
  if (r && before !== 'reveal' && r.phase === 'reveal') trackEnd('one_phone', r);
  S.localReady = false;
  S.localPick = [];
  saveLocal();
  render();
}

async function localStart() {
  const G = S.local;
  if (!L.canStart(G)) return;
  if (!freeCheck(G.settings, (k, v) => { L.setSetting(G, k, v); saveLocal(); })) return render();
  if ((await money.beforeRound('one_phone')) && money.takeNudge()) await nudgeOffer();
  if (S.local !== G || !L.canStart(G)) return render();
  track('round_start', roundProps('one_phone', G.players.length, G.settings));
  L.startRound(G, undefined, allowedCats(), seenWords);
  S.localView = 'game';
  buzz(60);
  localStep(() => true);
}

function localSetting(key, value) {
  L.setSetting(S.local, key, value);
  saveLocal();
  render();
}

function localPick(id) {
  const r = S.local.round;
  const limit = L.voteLimit(r);
  const cur = S.localPick;
  if (cur.includes(id)) S.localPick = cur.filter((x) => x !== id);
  else if (limit === 1) S.localPick = [id];
  else if (cur.length < limit) S.localPick = [...cur, id];
  render();
}

function localConfirmVote() {
  const { r, who } = localFor();
  if (r.phase === 'voting') localStep(() => L.castVote(r, who, S.localPick));
  else if (r.phase === 'pointing') localStep(() => L.point(r, S.localPick));
  if (r.phase === 'guess' || r.phase === 'reveal') buzz(60);
}

// ================================================================
// Cronômetro da rodada (nos dois modos)
// ================================================================

const TIMER_LABEL = { 0: 'Sem', 60: '1 min', 120: '2 min', 180: '3 min', 300: '5 min' };
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function timerRound() {
  if (S.mode === 'local') return S.local?.round;
  if (S.mode === 'host') return S.hostView === 'round' ? S.host?.round : null;
  if (S.mode === 'player') return S.view?.round?.participants?.includes(S.me?.id) ? S.view.round : null;
  return null;
}

// Mostrador (ou o botão de começar, pra quem pode começar). Some quando a rodada não tem cronômetro.
function timerBlock(r, startAct) {
  if (!r?.timer) return '';
  if (!r.timerEnds) {
    return startAct
      ? `<button class="btn btn-ghost" type="button" data-act="${startAct}">Começar cronômetro (${TIMER_LABEL[r.timer]})</button>`
      : `<p class="muted" data-timer-wait>Esta rodada tem cronômetro de ${TIMER_LABEL[r.timer]}.</p>`;
  }
  const left = L.timeLeft(r);
  return `<div class="paper"><div class="slip slip--msg slip--timer"><span class="slip-small">${left ? 'Tempo' : 'O tempo acabou'}</span><span class="slip-big" data-timer aria-live="off">${clock(left)}</span></div></div>`;
}

// Atualiza só o número na tela e vibra uma vez quando acaba.
let timerRang = '';
setInterval(() => {
  const r = timerRound();
  if (r?.phase !== 'playing' || !r.timerEnds) return;
  const left = L.timeLeft(r);
  const el = app.querySelector('[data-timer]');
  if (el) el.textContent = clock(left);
  const key = `${S.mode}:${r.n}:${r.timerEnds}`;
  if (!left && timerRang !== key) {
    timerRang = key;
    buzz([300, 120, 300]);
    render();
  }
}, 500);

// Anfitrião: começa o cronômetro da rodada pra todo mundo.
async function startHostTimer() {
  const r = S.host?.round;
  if (r?.phase !== 'playing' || !r.timer || r.timerEnds) return;
  r.timerEnds = Date.now() + r.timer * 1000;
  saveHost();
  await publishState();
  render();
}

// ================================================================
// Telas
// ================================================================

const MENU_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2.2" fill="currentColor"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><circle cx="19" cy="12" r="2.2" fill="currentColor"/></svg>`;
const menuButton = () => `<button class="icon-btn" type="button" data-act="menu" aria-label="Opções">${MENU_ICON}</button>`;

function nameField() {
  const saved = esc(store.get(NAME_KEY) || '');
  return `
    <label class="field">
      <span class="field-label">Seu nome</span>
      <input id="nome" name="nome" maxlength="20" required value="${saved}"
        placeholder="Como te chamam na roda" autocomplete="nickname" autocapitalize="words" enterkeyhint="go">
    </label>`;
}

function viewHome() {
  return `
  <section class="screen screen--home">
    <div class="hero">
      <div class="brand">
        <img class="brand-e" src="icons/e-nervoso.png" alt="" width="508" height="776" decoding="async">
        <h1 class="logo">Migué</h1>
        <p class="logo-sub">o jogo do impostor</p>
      </div>
      <div class="deck" aria-hidden="true">
        <span class="deal" style="--i: 0">Pizza</span>
        <span class="deal" style="--i: 1">Pizza</span>
        <span class="deal deal--odd" style="--i: 3">?</span>
        <span class="deal" style="--i: 2">Pizza</span>
      </div>
      <p class="tagline">Todo mundo recebe a mesma palavra. Menos&nbsp;um.</p>
    </div>
    <div class="modes">
      <section class="mode mode--qr" aria-labelledby="mode-qr">
        <h2 class="mode-title" id="mode-qr">Cada um no seu celular</h2>
        <p class="mode-sub">Você mostra o QR code e cada um vê a carta e vota no próprio celular. Precisa de internet.</p>
        <form class="stack" data-form="create" novalidate>
          ${nameField()}
          <button class="btn btn-primary" type="submit">Criar sala</button>
        </form>
      </section>
      <section class="mode" aria-labelledby="mode-local">
        <h2 class="mode-title" id="mode-local">Num celular só</h2>
        <p class="mode-sub">Sem internet. O celular passa de mão em mão pra cada um ver a carta.</p>
        <button class="btn btn-ghost" type="button" data-act="local">Jogar num celular só</button>
      </section>
    </div>
    <div class="home-links">
      <button class="link" type="button" data-act="rules">Como jogar</button>
      ${money.canBuy() && !money.isPremium() ? '<button class="link" type="button" data-act="complete">Migué Completo</button>' : ''}
    </div>
  </section>`;
}

// Site fora de uma sala: o jogo é no app. Quem chegou sem convite (QR de print, link solto)
// vê como baixar o app e como entrar na sala de alguém. Nada de criar sala nem jogar aqui.
let siteSeen = false;
function viewSite() {
  const android = /Android/i.test(navigator.userAgent || '');
  const play = android && S.config?.play_public === true;
  if (!siteSeen) {
    siteSeen = true;
    track('site_view', { android, play });
  }
  const how = play
    ? 'Baixe o app pra criar a sua sala e chamar a galera, ou pra jogar num celular só.'
    : android
      ? 'Ele chega na Play Store em breve. Criar a sua sala e jogar num celular só é pelo app.'
      : 'Por enquanto ele é só pra Android. Criar a sua sala e jogar num celular só é pelo app.';
  return `
  <section class="screen screen--home screen--site">
    <div class="hero">
      <div class="brand">
        <img class="brand-e" src="icons/e-nervoso.png" alt="" width="508" height="776" decoding="async">
        <h1 class="logo">Migué</h1>
        <p class="logo-sub">o jogo do impostor</p>
      </div>
      <p class="tagline">Todo mundo recebe a mesma palavra. Menos&nbsp;um.</p>
    </div>
    <div class="modes">
      <section class="mode mode--qr" aria-labelledby="site-app">
        <h2 class="mode-title" id="site-app">O Migué é um app</h2>
        <p class="mode-sub">${how}</p>
        ${play ? `<a class="btn btn-primary" href="${esc(PLAY_URL)}" target="_blank" rel="noopener" data-invite="site">Baixar o Migué</a>` : ''}
      </section>
      <section class="mode" aria-labelledby="site-join">
        <h2 class="mode-title" id="site-join">Te chamaram pra uma sala?</h2>
        <p class="mode-sub">Escaneie o QR code no celular de quem criou a sala, ou abra o link que te mandaram. Você entra pelo navegador, sem baixar nada.</p>
      </section>
    </div>
    <div class="home-links">
      <button class="link" type="button" data-act="rules">Como jogar</button>
      <a class="link" href="privacidade.html" target="_blank" rel="noopener">Política de privacidade</a>
    </div>
  </section>`;
}

// Primeira abertura do app: faixa de idade, sem nome e sem data de nascimento.
function viewAge() {
  return `
  <section class="screen screen--msg screen--age">
    <div class="paper tilt-l"><div class="slip slip--msg">
      <h1 class="slip-big" tabindex="-1" data-focus>Qual a sua idade?</h1>
      <span class="slip-small">Serve pra ajustar anúncios e estatísticas à sua idade. Fica só neste celular.</span>
    </div></div>
    <div class="actions">
      <button class="btn btn-ghost" type="button" data-act="age" data-age="menos13">Menos de 13 anos</button>
      <button class="btn btn-ghost" type="button" data-act="age" data-age="13a17">De 13 a 17 anos</button>
      <button class="btn btn-ghost" type="button" data-act="age" data-age="18mais">18 anos ou mais</button>
    </div>
  </section>`;
}

function viewJoin() {
  const v = S.view;
  const names = (v?.players || []).map((p) => p.name);
  const seats = openSeats(v);
  const slip = v?.host?.name
    ? `<span class="slip-big" data-fit>${esc(v.host.name)}</span><span class="slip-small">chamou você pra roda</span>`
    : `<span class="slip-small">Procurando a sala…</span>`;
  return `
  <section class="screen screen--home">
    <div class="hero">
      <div class="paper tilt-r"><div class="slip slip--invite">${slip}</div></div>
      ${names.length ? `<p class="muted">Na roda: ${esc(joinNames(names))}</p>` : ''}
    </div>
    ${seats.length ? `<section class="seats">
      <h2 class="section-title">Caiu da rodada?</h2>
      <p class="row-sub">Toque no seu nome pra voltar com a mesma carta.</p>
      <div class="chips" role="group" aria-label="Voltar pra rodada" data-seats>
        ${seats.map((p) => `<button class="chip${Number.isInteger(p.c) ? ' has-pc' : ''}" type="button" data-act="seat" data-id="${esc(p.id)}"${pcStyle(p.c)}>${esc(p.name)}</button>`).join('')}
      </div>
    </section>` : ''}
    <div class="stack">
      <form class="stack" data-form="join" novalidate>
        ${nameField()}
        <button class="btn btn-primary" type="submit">Entrar na sala</button>
      </form>
      <button class="link" type="button" data-act="rules">Como jogar</button>
    </div>
  </section>`;
}

function qrSvg(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  }
  const q = 4; // margem branca exigida pelos leitores
  return `<svg viewBox="${-q} ${-q} ${n + 2 * q} ${n + 2 * q}" shape-rendering="crispEdges" role="img" aria-label="QR code para entrar na sala"><rect x="${-q}" y="${-q}" width="${n + 2 * q}" height="${n + 2 * q}" fill="#fff"/><path d="${d}" fill="#141d5e"/></svg>`;
}

function rosterSlip(players, myId, canKick) {
  const items = players.map((p) => {
    const me = p.id === myId;
    const tags = me
      ? '<span class="tag">você</span>'
      : `${p.on ? '' : '<span class="tag">sem conexão</span>'}${canKick ? `<button class="x" type="button" data-act="kick" data-id="${esc(p.id)}" aria-label="Tirar ${esc(p.name)} da roda">tirar</button>` : ''}`;
    return `<li class="${p.on || me ? '' : 'is-off'}"${pcStyle(p.c)}><span class="dot" aria-hidden="true"></span><span class="nm">${esc(p.name)}</span>${tags}</li>`;
  });
  return `<div class="paper"><ul class="slip slip--list" aria-label="Pessoas na roda">${items.join('')}</ul></div>`;
}

// ---------- trancas do Migué Completo (só no app) ----------

const LOCK_SVG = '<svg class="lock" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M5 7V5a3 3 0 0 1 6 0v2h.5A1.5 1.5 0 0 1 13 8.5v5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 13.5v-5A1.5 1.5 0 0 1 4.5 7H5Zm1.5 0h3V5a1.5 1.5 0 0 0-3 0v2Z"/></svg>';

// Chip de tema ou dificuldade: trancado mostra o cadeado e, ao tocar, a oferta.
function chip(kind, id, label, pressed, attr, extra = '') {
  const locked = money.locked(kind, id);
  const name = locked ? ` aria-label="${esc(label)}, do Migué Completo"` : '';
  return `<button class="chip${extra ? ` ${extra}` : ''}${locked ? ' chip--locked' : ''}" type="button" ${attr}="${id}"${locked ? ' data-locked' : ''}${name} aria-pressed="${pressed}">${locked ? LOCK_SVG : ''}${label}</button>`;
}
const lockAttr = (kind, id) => (money.locked(kind, id) ? 'data-locked' : '');
const lockNote = (kind, id) => (money.locked(kind, id) ? ` <span class="lock-tag">${LOCK_SVG}Completo</span>` : '');

// ---------- temas: uma linha nos ajustes e a grade numa folha ----------

const CHECK_SVG = '<svg class="tema-check" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M6.2 11.6 2.9 8.3l1.2-1.2 2.1 2.1 5.7-5.7 1.2 1.2z"/></svg>';

// Resumo da escolha: "Todos os temas", "Comida e Animais", "Comida, Animais e mais 3".
function themeSummary(st) {
  const ids = chosenCats(selOf(st));
  if (!ids) return 'Todos os temas';
  const names = ids.map(labelFor);
  return names.length <= 3 ? joinNames(names) : `${names.slice(0, 2).join(', ')} e mais ${names.length - 2}`;
}

// Linha "Temas" dos ajustes: mostra a escolha e, ao tocar, abre a grade.
function themeRow(st) {
  const ids = chosenCats(selOf(st));
  const locked = (ids || []).filter((id) => money.locked('cat', id)).length;
  const note = !locked ? '' : ids.length === 1 ? 'É do Migué Completo' : locked === 1 ? 'Um deles é do Migué Completo' : `${locked} deles são do Migué Completo`;
  return `<div>
        <h2 class="section-title">Temas das palavras</h2>
        <button class="theme-row" type="button" data-act="temas" aria-haspopup="dialog" aria-label="Temas das palavras: ${esc(themeSummary(st))}. Trocar">
          <span><span class="row-title" data-temas>${esc(themeSummary(st))}</span>${note ? `<span class="row-sub">${note}</span>` : ''}</span>
          <span class="theme-row-go">Trocar</span>
        </button>
      </div>`;
}

// Um post-it da grade: escolhido (creme com visto), livre (contorno) ou trancado (cadeado, abre a oferta).
function themeTile(id, label, on) {
  const locked = id !== ALL.id && money.locked('cat', id);
  const name = locked ? ` aria-label="${esc(label)}, do Migué Completo"` : '';
  // Trancado e ainda escolhido (vídeo de uma sessão que já fechou): o toque só tira da escolha.
  const offer = locked && !on;
  const act = offer ? `data-ret="lock:${id}"` : `data-tema="${id}"`;
  // Tema da semana: grátis até domingo, com uma etiqueta pra pessoa saber por que está aberto.
  const week = id === money.weeklyCat();
  const weekName = week ? ` aria-label="${esc(label)}, grátis esta semana"` : '';
  return `<button class="tema${on ? ' tema--on' : ''}${locked ? ' tema--locked' : ''}${id === ALL.id ? ' tema--all' : ''}" type="button" ${act}${name || weekName}${offer ? '' : ` aria-pressed="${on}"`}>${locked ? LOCK_SVG : on ? CHECK_SVG : ''}<span>${esc(label)}${week ? '<small class="tema-tag">Grátis esta semana</small>' : ''}</span></button>`;
}

function themeGrid(draft) {
  const all = !draft.size;
  const groups = GROUPS.map((g) => ({ ...g, cats: g.cats.filter((id) => shownCats().some((c) => c.id === id)) })).filter((g) => g.cats.length);
  return `${themeTile(ALL.id, 'Todos os temas', all)}
    ${groups.map((g, i) => `<div class="tema-group" role="group" aria-labelledby="tg-${i}">
      <h3 class="tema-group-title" id="tg-${i}">${esc(g.label)}</h3>
      <div class="tema-grid">${g.cats.map((id) => themeTile(id, labelFor(id), draft.has(id))).join('')}</div>
    </div>`).join('')}`;
}

// Tema nas métricas: até 3 temas vai a lista; mais que isso, "varios" (o texto tem limite de tamanho).
const themeProp = (ids) => (!ids.length ? ALL.id : ids.length <= 3 ? ids.join('+') : 'varios');

const useLabel = (draft) => (!draft.size ? 'Usar todos os temas' : draft.size === 1 ? 'Usar 1 tema' : `Usar ${draft.size} temas`);

// Toque num tema da grade. "Todos os temas" fica sozinho; tirar o último volta pra todos.
function toggleTheme(draft, id) {
  if (id === ALL.id) return draft.clear();
  if (draft.has(id)) draft.delete(id);
  else draft.add(id);
}

// Uma frase sobre o tema da semana, na folha de temas (só no grátis do app).
function weekLine() {
  const id = money.weeklyCat();
  return id ? ` ${esc(labelFor(id))} está grátis até domingo. Toda segunda entra outro.` : '';
}

// Folha com a grade. Devolve "ok", "lock:<tema>" (tocou num trancado) ou null (fechou sem usar).
function themeSheet(draft, focusId = null) {
  const done = sheet(`
    <h2 class="sheet-title">Temas das palavras</h2>
    <p>Escolha um ou vários. Com a dica ligada, o impostor fica sabendo o tema da palavra que saiu.${weekLine()}</p>
    <div class="tema-list" data-tema-list>${themeGrid(draft)}</div>
    <div class="tema-foot">
      <button class="btn btn-primary" type="button" data-ret="ok" data-tema-use>${useLabel(draft)}</button>
    </div>`);
  const onTap = (e) => {
    const b = e.target.closest('[data-tema]');
    if (!b) return;
    toggleTheme(draft, b.dataset.tema);
    const top = dlg.scrollTop;
    dlg.querySelector('[data-tema-list]').innerHTML = themeGrid(draft);
    dlg.scrollTop = top;
    dlg.querySelector(`[data-tema="${b.dataset.tema}"]`)?.focus();
    dlg.querySelector('[data-tema-use]').textContent = useLabel(draft);
  };
  dlg.addEventListener('click', onTap);
  if (focusId) dlg.querySelector(`[data-tema="${focusId}"]`)?.scrollIntoView({ block: 'center' });
  return done.finally(() => dlg.removeEventListener('click', onTap));
}

// Abre a grade com a escolha atual. Tema trancado: oferta; liberado (compra ou vídeo), já entra marcado.
async function pickThemes() {
  const st = S.mode === 'local' ? S.local?.settings : S.host?.settings;
  if (!st) return;
  const draft = new Set((chosenCats(selOf(st)) || []).filter((id) => shownCats().some((c) => c.id === id)));
  let focusId = null;
  for (;;) {
    const ret = await themeSheet(draft, focusId);
    if (ret?.startsWith('lock:')) {
      const id = ret.slice(5);
      if ((await unlockFeature('cat', id)) && !draft.has(id)) toggleTheme(draft, id);
      focusId = id;
      continue;
    }
    if (ret !== 'ok') return render();
    const sel = draft.size ? [...draft] : ALL.id;
    store.set(TEMAS_KEY, sel);
    track('themes_pick', { n_themes: draft.size, theme: themeProp([...draft]) });
    return setSetting('cats', sel);
  }
}

// Nome do que está trancado e a concordância ("liberado" ou "liberada").
const LOCK_NAME = {
  cat: (id) => [`O tema ${CATEGORIES.find((c) => c.id === id)?.label || id}`, 'liberado'],
  level: (id) => [`O nível ${LEVELS.find((l) => l.id === id)?.label || id}`, 'liberado'],
  mode: (id) => (id === 'judge' ? ['O modo juiz', 'liberado'] : ['A palavra parecida', 'liberada']),
};

// Toque em algo trancado: oferta com compra ou vídeo que libera só isso até fechar o app.
async function unlockFeature(kind, id) {
  track('lock_tap', { kind, item: id });
  const [what, done] = LOCK_NAME[kind](id);
  const ret = await offerSheet({
    title: `${what} é do Migué Completo`,
    lead: money.canBuy()
      ? 'Compre uma vez e libere tudo, ou assista um vídeo pra liberar só isso até fechar o app.'
      : 'Assista um vídeo pra liberar só isso até fechar o app.',
    watch: 'Assistir um vídeo e liberar',
    from: `lock_${kind}`,
  });
  if (ret?.startsWith('buy')) return buyComplete(`lock_${kind}`, ret);
  if (ret === 'restore') { await restoreComplete(); return !money.locked(kind, id); }
  if (ret === 'watch') {
    const res = await money.watchToUnlock(`${kind}:${id}`);
    if (res === 'ok') { toast(`${what} está ${done} até você fechar o app.`); return true; }
    toast(res === 'cancelled' ? 'O vídeo fechou antes do fim, então não liberou.' : videoFailText(res));
  }
  return false;
}

// Antes de começar: opção trancada que ficou salva (liberada por vídeo numa sessão anterior)
// volta pra uma grátis, com aviso. Devolve false quando mudou algo, pra pessoa ver antes de começar.
function freeCheck(st, set) {
  // Configuração antiga com o tema Festa +18: vira Festa (as palavras de bebida entram só quando a idade deixa).
  if (isAdultCat(st.cat) || (Array.isArray(st.cats) && st.cats.some(isAdultCat))) set('cats', chosenCats(selOf(st)) ?? ALL.id);
  const changed = [];
  // Tema liberado por vídeo numa sessão anterior: só ele sai da escolha, os outros ficam.
  const chosen = chosenCats(selOf(st)) || [];
  const keep = chosen.filter((id) => !money.locked('cat', id));
  if (keep.length < chosen.length) { set('cats', keep.length ? keep : ALL.id); changed.push(chosen.length > 1 ? 'os temas' : 'o tema'); }
  if (money.locked('level', levelOf(st.level))) { set('level', freeTier(S.config).levels.includes(DEFAULT_LEVEL) ? DEFAULT_LEVEL : freeTier(S.config).levels[0] || DEFAULT_LEVEL); changed.push('a dificuldade'); }
  if (st.similar && money.locked('mode', 'similar')) { set('similar', false); changed.push('a palavra parecida'); }
  if (st.judge && money.locked('mode', 'judge')) { set('judge', false); changed.push('o modo juiz'); }
  if (!changed.length) return true;
  toast(`Sem o Migué Completo, mudei ${joinNames(changed)}. Confira e comece de novo.`);
  return false;
}

// Sala com QR no modo grátis: avisa o limite antes, e não só na hora de começar.
function limitNote(n) {
  if (!money.qrLimited()) return '';
  const max = money.qrMax();
  if (n <= max) return `<p class="muted note" data-limit>A sala grátis vai até ${max} pessoas.</p>`;
  return `<div class="limit-box" data-limit role="status">
      <p>Com ${n} pessoas, a sala passou do limite grátis de ${max}. Pra começar, libere a sala ou toque em <strong>tirar</strong> em alguém.</p>
      <button class="btn btn-ghost btn-small" type="button" data-act="unlock">Liberar a sala</button>
    </div>`;
}

function viewLobby() {
  const H = S.host;
  const n = H.players.length;
  const missing = Math.max(0, minPlayers(H) - n);
  const maxImp = maxImpFor(H);
  const imp = Math.min(H.settings.impostors, maxImp);
  const level = levelOf(H.settings.level);
  const score = scoreFor(H);
  const r = H.round;
  const ready = H.broker != null;
  const extra = judgeOn(H) ? 1 : 0; // o juiz não conta na rodada
  const impNote = maxImp === 1 ? `Com ${6 + extra} pessoas ou mais, dá pra ter 2.` : maxImp === 2 ? `Com ${9 + extra} pessoas ou mais, dá pra ter 3.` : '';
  const faltam = missing === 1 ? 'Falta 1 pessoa' : `Faltam ${missing} pessoas`;

  let actions;
  if (!r) {
    actions = missing
      ? `<button class="btn btn-primary" type="button" disabled>${faltam}</button>`
      : `<button class="btn btn-primary" type="button" data-act="start">Começar rodada</button>`;
  } else if (r.phase === 'reveal') {
    actions = `
      <button class="btn btn-primary" type="button" data-act="start" ${missing ? 'disabled' : ''}>${missing ? faltam : 'Próxima rodada'}</button>
      <button class="btn btn-ghost" type="button" data-act="round">Ver resultado da rodada ${r.n}</button>`;
  } else {
    const back = r.phase === 'voting' ? 'Voltar pra votação' : r.phase === 'guess' ? 'Voltar pro palpite' : `Voltar pra rodada ${r.n}`;
    actions = `
      <button class="btn btn-primary" type="button" data-act="round">${back}</button>
      <button class="btn btn-ghost" type="button" data-act="start" ${missing ? 'disabled' : ''}>Sortear outra rodada</button>`;
  }

  return `
  <section class="screen screen--lobby" data-room="${esc(H.room)}">
    <header class="top"><h1 class="title">Sua sala</h1>${menuButton()}</header>

    <div class="qr">
      <div class="paper qr-paper">
        <div class="slip slip--qr" ${ready ? `data-invite="${esc(inviteUrl())}"` : ''}>
          ${ready ? qrSvg(inviteUrl()) : '<span class="slip-small">Preparando a sala…</span>'}
          <p class="qr-caption">Aponte a câmera pra entrar</p>
        </div>
      </div>
      <button class="btn btn-ghost btn-small" type="button" data-act="share" ${ready ? '' : 'disabled'}>Mandar convite por link</button>
    </div>

    <section>
      <h2 class="section-title">Na roda <span class="count">${n}</span></h2>
      ${rosterSlip(H.players, H.id, true)}
      ${limitNote(n)}
    </section>
    ${score ? `<section>
      <h2 class="section-title">Placar <span class="count">${score.rounds} ${score.rounds === 1 ? 'rodada' : 'rodadas'}</span></h2>
      ${scoreSlip(score, H.id)}
    </section>` : ''}

    <section class="settings" aria-label="Ajustes da rodada">
      ${themeRow(H.settings)}
      <div>
        <h2 class="section-title">Dificuldade</h2>
        <div class="chips" role="group" aria-label="Dificuldade das palavras">
          ${LEVELS.map((l) => chip('level', l.id, l.label, level === l.id, 'data-act="level" data-level', 'chip--level')).join('')}
        </div>
        <p class="row-sub level-note" data-level-note>${LEVELS.find((l) => l.id === level).note}${judgeOn(H) ? ' No modo juiz, vale pras sugestões do juiz.' : ''}</p>
      </div>
      <div class="row">
        <div><span class="row-title">Impostores</span>${impNote ? `<span class="row-sub">${impNote}</span>` : ''}</div>
        <div class="stepper">
          <button type="button" data-act="imp" data-d="-1" aria-label="Menos impostores" ${imp <= 1 ? 'disabled' : ''}>−</button>
          <output aria-live="polite">${imp}</output>
          <button type="button" data-act="imp" data-d="1" aria-label="Mais impostores" ${imp >= maxImp ? 'disabled' : ''}>+</button>
        </div>
      </div>
      <label class="row">
        <span><span class="row-title">Impostor com palavra parecida${lockNote('mode', 'similar')}</span><span class="row-sub">Recebe uma palavra parecida (ônibus em vez de carro) e não sabe que é o impostor.</span></span>
        <input class="switch" type="checkbox" data-act="similar" ${lockAttr('mode', 'similar')} ${similarOn(H) ? 'checked' : ''}>
      </label>
      ${similarOn(H) ? '' : `<label class="row">
        <span><span class="row-title">Dica pro impostor</span><span class="row-sub">Ele fica sabendo o tema da palavra.</span></span>
        <input class="switch" type="checkbox" data-act="hint" ${H.settings.hint ? 'checked' : ''}>
      </label>`}
      <label class="row">
        <span><span class="row-title">Juiz escolhe a palavra${lockNote('mode', 'judge')}</span><span class="row-sub">A cada rodada, alguém é sorteado pra escrever a palavra e fica de fora. Precisa de 4 pessoas.</span></span>
        <input class="switch" type="checkbox" data-act="judge" ${lockAttr('mode', 'judge')} ${judgeOn(H) ? 'checked' : ''}>
      </label>
      <div>
        <h2 class="section-title">Cronômetro</h2>
        <div class="chips" role="group" aria-label="Tempo da rodada">
          ${L.TIMERS.map((t) => `<button class="chip" type="button" data-act="timer" data-t="${t}" aria-pressed="${(H.settings.timer || 0) === t}">${TIMER_LABEL[t]}</button>`).join('')}
        </div>
        <p class="row-sub level-note">Quem criou a sala começa a contar, e o tempo aparece no celular de todo mundo.</p>
      </div>
    </section>

    <div class="actions actions--sticky">${actions}</div>
  </section>`;
}

// O que o juiz vê ao segurar o papel: a palavra e quem é o impostor.
function judgeFace(card, players) {
  const names = joinNames((card.impostors || []).map((id) => nameIn(players, id)));
  const multi = (card.impostors || []).length > 1;
  return `<span class="face face--judge">
       <span class="face-label">A palavra</span>
       <span class="word" data-fit>${esc(card.word)}</span>
       <span class="judge-imp">${multi ? 'Impostores' : 'Impostor'}: <span data-judge-imps>${esc(names)}</span></span>
       ${card.impWord ? `<span class="judge-impword">com a palavra <span data-judge-impword>${esc(card.impWord)}</span></span>` : ''}
     </span>`;
}

function secretSlip(card, n, players) {
  if (!card) {
    return `<div class="paper"><div class="slip slip--secret is-waiting">
      <span class="cover"><span class="cover-main">Recebendo sua palavra…</span></span>
    </div></div>`;
  }
  const judge = card.role === 'judge';
  let face;
  if (judge) face = judgeFace(card, players);
  else if (card.role === 'impostor') {
    face = `<span class="face face--imp">
         <span class="imp" data-fit>${card.multi ? 'Você é um dos impostores' : 'Você é o impostor'}</span>
         ${card.hint ? `<span class="hint">Tema: ${esc(card.hint)}</span>` : ''}
         <span class="face-note">Dá o migué: descubra a palavra sem se entregar.</span>
       </span>`;
  } else {
    face = `<span class="face face--word">
         <span class="face-label">Sua palavra</span>
         <span class="word" data-fit>${esc(card.word)}</span>
       </span>`;
  }
  const sub = judge ? 'a palavra e quem é o impostor' : `sua palavra da rodada ${n}`;
  return `<div class="paper"><button type="button" class="slip slip--secret" data-slip aria-pressed="false" aria-label="Segure pra ver ${sub}">
    <span class="cover"><span class="cover-main">Segure pra ver</span><span class="cover-sub">${sub}</span></span>
    ${face}
  </button></div>`;
}

function viewRound(isHost) {
  const r = isHost ? S.host.round : S.view.round;
  const players = isHost ? S.host.players : S.view.players;
  const myId = isHost ? S.host.id : S.me.id;
  const card = isHost ? cardFor(S.host.id) : S.card?.n === r.n ? S.card : null;
  const first = r.first === myId ? 'Você começa.' : `Quem começa: ${esc(nameIn(players, r.first))}.`;
  const iJudge = r.judge === myId;
  const nImp = voteLimit(r);
  const how = iJudge
    ? 'Você é o juiz: está fora desta rodada. Acompanhe as dicas e, no fim, confira se o impostor acerta a palavra.'
    : 'Cada um fala uma palavra ligada à sua, seguindo a roda. Depois de uma ou duas voltas, abram a votação.';
  const impNote = nImp > 1 ? `<p class="muted" data-imp-count>Nesta rodada são ${nImp} impostores. Na votação, dá pra circular até ${nImp} nomes.</p>` : '';
  return `
  <section class="screen screen--round" data-round="${r.n}">
    <header class="top"><h1 class="title">${iJudge ? `Rodada ${r.n}: você é o juiz` : `Rodada ${r.n}`}</h1>${menuButton()}</header>
    ${secretSlip(card, r.n, players)}
    <div class="stack-tight">
      <p class="first" data-first>${first}</p>
      <p class="muted">${how}</p>
      ${impNote}
      ${r.similar && !iJudge ? '<p class="muted" data-similar-note>Alguém recebeu uma palavra parecida e não sabe que é o impostor. Pode ser você.</p>' : ''}
      ${r.judge && !iJudge ? `<p class="muted" data-judge-note>${esc(nameIn(players, r.judge))} é o juiz e está fora desta rodada.</p>` : ''}
    </div>
    ${timerBlock(r, isHost ? 'timer-go' : null)}
    ${isHost
      ? `<div class="actions">
           <button class="btn btn-primary" type="button" data-act="vote-open">Abrir votação</button>
           <button class="btn btn-ghost" type="button" data-act="lobby">Sala e QR code</button>
           <button class="link" type="button" data-act="reveal">Revelar sem votar</button>
         </div>`
      : `<p class="muted foot">Quando ${esc(S.view.host.name)} abrir a votação, ela aparece aqui.</p>`}
  </section>`;
}

// Papelzinho pequeno pra relembrar a própria palavra durante a votação.
function miniSlip(card, players) {
  if (!card) return '';
  const judge = card.role === 'judge';
  let face;
  if (judge) face = judgeFace(card, players);
  else if (card.role === 'impostor') face = `<span class="face face--imp"><span class="imp" data-fit>${card.multi ? 'Você é um dos impostores' : 'Você é o impostor'}</span></span>`;
  else face = `<span class="face face--word"><span class="word" data-fit>${esc(card.word)}</span></span>`;
  const label = judge ? 'Segure pra lembrar a palavra e o impostor' : 'Segure pra lembrar sua palavra';
  return `<div class="paper"><button type="button" class="slip slip--secret slip--mini${judge ? ' slip--mini-judge' : ''}" data-slip aria-pressed="false" aria-label="${label}">
    <span class="cover"><span class="cover-main">${label}</span></span>
    ${face}
  </button></div>`;
}

function viewVote(isHost) {
  const r = isHost ? S.host.round : S.view.round;
  const players = isHost ? S.host.players : S.view.players;
  const myId = isHost ? S.host.id : S.me.id;
  const iJudge = r.judge === myId;
  const present = (id) => players.some((p) => p.id === id);
  const limit = voteLimit(r);
  const multi = limit > 1;
  const mine = isHost ? asList(r.votes?.[myId]) : myTargets(r);
  const full = multi && mine.length >= limit;
  const voted = isHost ? Object.keys(r.votes || {}).filter((id) => asList(r.votes[id]).length) : votedIds(r);
  const voters = inPlay(r).filter(present); // o juiz não vota nem recebe voto
  const done = voters.filter((id) => voted.includes(id));
  const missing = voters.filter((id) => !voted.includes(id)).map((id) => (id === myId ? 'você' : nameIn(players, id)));
  const options = voters.filter((id) => id !== myId);
  const card = isHost ? cardFor(S.host.id) : S.card?.n === r.n ? S.card : null;

  const progress = !missing.length
    ? 'Todo mundo já votou.'
    : missing.length <= 3
      ? `${done.length} de ${voters.length} votaram. ${missing.length > 1 ? 'Faltam' : 'Falta'} ${esc(joinNames(missing))}.`
      : `${done.length} de ${voters.length} votaram.`;

  const ballot = iJudge
    ? `<div class="paper"><div class="slip slip--judge">
         <span class="slip-big" data-fit>Você é o juiz</span>
         <span class="slip-small" data-judge-novote>Nesta rodada você não vota. Só acompanha.</span>
       </div></div>
       <p class="muted" data-progress>${progress}</p>`
    : `<div class="stack-tight">
         <p class="first" data-myvote>${mine.length
           ? `Seu voto: ${esc(joinNames(mine.map((id) => nameIn(players, id))))}.`
           : multi ? `Circule até ${limit} nomes.` : 'Toque em quem você acha que é o impostor.'}</p>
         <p class="muted" data-progress>${!mine.length ? '' : !multi ? 'Dá pra mudar até a revelação. '
           : full ? 'Pra trocar, toque num nome circulado. ' : `Dá pra circular mais ${limit - mine.length}. `}${progress}</p>
       </div>
       <div class="paper paper--peek">${eFace('desconfiado', 'e-peek')}<div class="slip slip--vote">
         <p class="vote-q" id="vote-q">${multi ? 'Quem são os impostores?' : 'Quem é o impostor?'}</p>
         <ul class="vote-list" role="${multi ? 'group' : 'radiogroup'}" aria-labelledby="vote-q">
           ${options.map((id) => {
             const on = mine.includes(id);
             const off = full && !on; // já circulou o máximo: só dá pra desmarcar
             return `<li><button type="button" class="vote-opt${pcClass(players, id)}"${pcOf(players, id)} role="${multi ? 'checkbox' : 'radio'}" aria-checked="${on}"${off ? ' aria-disabled="true"' : ''} data-act="vote" data-id="${esc(id)}"><span class="nm">${esc(nameIn(players, id))}</span></button></li>`;
           }).join('')}
         </ul>
       </div></div>`;

  return `
  <section class="screen screen--vote" data-round="${r.n}">
    <header class="top"><h1 class="title">Votação da rodada ${r.n}</h1>${menuButton()}</header>
    ${ballot}
    ${miniSlip(card, players)}
    ${isHost
      ? `<div class="actions">
           <button class="btn btn-primary" type="button" data-act="reveal">Revelar resultado</button>
           <button class="btn btn-ghost" type="button" data-act="lobby">Sala e QR code</button>
         </div>`
      : `<p class="muted foot">Quando ${esc(S.view.host.name)} revelar, o resultado aparece aqui.</p>`}
  </section>`;
}

function tallySlip(r, t, players, myId) {
  const who = (id) => (id === myId ? 'você' : nameIn(players, id));
  const lines = t.rows.map(({ target, voters }) => `
      <li class="tally-row${pcClass(players, target)}"${pcOf(players, target)}><span class="nm${r.impostors.includes(target) ? ' is-imp' : ''}">${esc(nameIn(players, target))}${target === myId ? ' (você)' : ''}</span><span class="n-votes">${voters.length} ${voters.length === 1 ? 'voto' : 'votos'}</span></li>
      <li class="tally-by"><span>de ${esc(joinNames(voters.map(who)))}</span></li>`).join('');
  return `
    <section>
      <h2 class="section-title">Votos</h2>
      <div class="paper"><ul class="slip slip--list slip--tally" data-tally>${lines}</ul></div>
    </section>`;
}

// Placar: quem tem quantos pontos (e quanto ganhou nesta rodada, na revelação).
function scoreSlip(score, myId, { delta = false, plain = false } = {}) {
  const rows = score.rows.map((x) => `
      <li class="score-row${x.id === myId ? ' is-me' : ''}${Number.isInteger(x.c) ? ' has-pc' : ''}"${pcStyle(x.c)}><span class="nm">${esc(x.name)}${x.id === myId ? ' (você)' : ''}</span>${delta && x.delta ? `<span class="delta">+${x.delta}</span>` : ''}<span class="pts">${x.pts} ${x.pts === 1 ? 'pt' : 'pts'}</span></li>`).join('');
  if (plain) return `<ol class="score-list" data-score>${rows}</ol>`;
  return `<div class="paper"><ol class="slip slip--list slip--score" data-score>${rows}</ol></div>`;
}

function awardsList(score) {
  if (!score?.awards?.length) return '';
  return `<ul class="awards" data-awards>${score.awards.map((a) => `
      <li><span class="award-title">${esc(a.title)}</span><span class="award-who">${esc(joinNames(a.names))}</span><span class="award-desc">${esc(a.desc)}</span></li>`).join('')}</ul>`;
}

const POINTS_HELP = `
  <ul class="points-help">
    <li>Votou certo num impostor: +${POINTS.correct}</li>
    <li>Impostor que a roda não pegou: +${POINTS.escaped}</li>
    <li>Impostor pego que acerta a palavra: +${POINTS.stole}</li>
  </ul>`;

const roundOf = (isHost) => (isHost ? S.host.round : S.view.round);
const playersOf = (isHost) => (isHost ? S.host.players : S.view.players);
const myIdOf = (isHost) => (isHost ? S.host.id : S.me.id);

// As caras do É (o mascote do ícone). A cara do resultado é a mesma pra toda a roda e só sai
// depois que o impostor já foi revelado, então não entrega ninguém.
const E_FACES = {
  nervoso: [508, 776],
  flagra: [365, 480],
  assobiando: [278, 480],
  rindo: [305, 480],
  desconfiado: [266, 480],
};
const VERDICT_FACE = {
  guess: 'nervoso', // a roda pegou e o impostor vai chutar a palavra
  partial: 'nervoso',
  caught: 'flagra',
  missed: 'assobiando', // o migué colou
  tie: 'assobiando',
  stolen: 'rindo', // pego, mas acertou a palavra e roubou a vitória
};

function eFace(face, cls) {
  const [w, h] = E_FACES[face];
  return `<img class="${cls}" src="icons/e-${face}.png" alt="" width="${w}" height="${h}" decoding="async" data-face="${face}">`;
}

function verdictBlock(v, kind) {
  if (!v) return '';
  const face = VERDICT_FACE[kind];
  const txt = `<p class="verdict-main" data-verdict="${kind}">${esc(v[0])}</p>${v[1] ? `<p class="muted" data-verdict-sub>${esc(v[1])}</p>` : ''}`;
  if (!face) return `<div class="verdict">${txt}</div>`;
  return `<div class="verdict has-face">${eFace(face, 'e-face')}<div class="verdict-txt">${txt}</div></div>`;
}

function impostorSlip(r, players, myId) {
  const names = r.impostors.map((id) => (id === myId ? 'você' : nameIn(players, id)));
  return `<div class="paper tilt-r drop"><div class="slip slip--reveal">
      <span class="face-label">${r.impostors.length > 1 ? 'Os impostores eram' : 'O impostor era'}</span>
      <span class="reveal-name" data-impostors data-fit>${esc(joinNames(names))}</span>
    </div></div>`;
}

// Depois da votação: a roda já sabe quem era o impostor, mas a palavra continua escondida
// até quem foi pego chutar.
function viewGuess(isHost) {
  const r = roundOf(isHost);
  const players = playersOf(isHost);
  const myId = myIdOf(isHost);
  const nameOf = (id) => nameIn(players, id);
  const guessers = asList(r.guessers);
  const guessed = isHost ? Object.keys(r.guesses || {}) : asList(r.guessed);
  const view = { ...r, guesses: {}, guessed };
  const o = outcome(view);
  const v = verdictText(view, o, myId, nameOf, 'guess');
  const iGuess = guessers.includes(myId);
  const myGuess = isHost ? r.guesses?.[myId]?.text : S.me.guess?.n === r.n ? S.me.guess.text : null;
  const waiting = guessers.filter((id) => !guessed.includes(id) && !(id === myId && myGuess));
  const who = (id) => (id === myId ? 'você' : nameOf(id));
  let body;
  if (iGuess && !myGuess) {
    body = `<form class="stack" data-form="guess" novalidate>
        <label class="field">
          <span class="field-label">${r.similar ? 'Qual era a palavra da roda?' : 'Qual era a palavra?'}</span>
          <input id="palpite" name="palpite" maxlength="30" required autocomplete="off" autocapitalize="sentences"
            spellcheck="false" enterkeyhint="send" placeholder="Seu palpite">
        </label>
        <p class="muted">${r.similar ? 'A sua palavra era parecida, mas não era a mesma. ' : ''}Você tem uma chance.</p>
        <button class="btn btn-primary" type="submit">Chutar</button>
      </form>`;
  } else {
    const lines = guessers.map((id) => {
      const done = !waiting.includes(id);
      return `<li class="${done ? '' : 'is-off'}"${pcOf(players, id)}><span class="dot" aria-hidden="true"></span><span class="nm">${esc(id === myId ? 'Você' : nameOf(id))}</span><span class="tag">${done ? 'já chutou' : 'pensando…'}</span></li>`;
    }).join('');
    body = `${myGuess ? `<p class="lead" data-my-guess>Seu palpite: “${esc(myGuess)}”.</p>` : ''}
      <div class="paper"><ul class="slip slip--list" data-guessers aria-label="Quem vai chutar">${lines}</ul></div>
      <p class="muted" data-guess-wait>${waiting.length
        ? `A palavra aparece quando ${esc(joinNames(waiting.map(who)))} ${waiting.length > 1 ? 'chutarem' : 'chutar'}.`
        : 'Mostrando a palavra…'}</p>`;
  }
  const t = tally(r);
  return `
  <section class="screen screen--guess" data-round="${r.n}">
    <header class="top"><h1 class="title">Rodada ${r.n}</h1>${menuButton()}</header>
    ${verdictBlock(v, 'guess')}
    ${impostorSlip(r, players, myId)}
    ${body}
    ${t.rows.length ? tallySlip(r, t, players, myId) : ''}
    ${isHost
      ? `<div class="actions">
           <button class="btn btn-ghost" type="button" data-act="reveal-word">Mostrar a palavra agora</button>
           <p class="row-sub">Pula o palpite de quem ainda não chutou.</p>
           <button class="btn btn-ghost" type="button" data-act="lobby">Sala e QR code</button>
         </div>`
      : ''}
  </section>`;
}

function guessesBlock(r, o, players, myId, decider) {
  if (!o.guessers.length) return '';
  const rows = o.guessers.map((id) => {
    const g = r.guesses?.[id];
    const right = o.right.includes(id);
    const name = id === myId ? 'Você' : nameIn(players, id);
    const rule = decider && g
      ? `<li class="guess-rule"><span class="row-sub">Valeu?</span>
           <button class="chip chip--mini" type="button" data-act="rule" data-id="${esc(id)}" data-ok="1" aria-pressed="${right}">Valeu</button>
           <button class="chip chip--mini" type="button" data-act="rule" data-id="${esc(id)}" data-ok="0" aria-pressed="${!right}">Não valeu</button>
         </li>`
      : '';
    return `<li class="guess-row${pcClass(players, id)}"${pcOf(players, id)} data-guess="${esc(id)}"><span class="nm">${esc(name)}</span><span class="guess-text">${g ? `“${esc(g.text)}”` : 'não chutou'}</span>${g ? `<span class="tag ${right ? 'is-right' : 'is-wrong'}">${right ? 'acertou' : 'errou'}</span>` : ''}</li>${rule}`;
  }).join('');
  return `
    <section>
      <h2 class="section-title">${o.guessers.length > 1 ? 'Palpites' : 'Palpite'}</h2>
      <div class="paper"><ul class="slip slip--list slip--guesses" data-guesses>${rows}</ul></div>
      ${decider && o.guessers.some((id) => r.guesses?.[id]) ? '<p class="row-sub note">Você decide se o palpite vale. O app já aceita diferença de acento, maiúscula e plural.</p>' : ''}
    </section>`;
}

function viewReveal(isHost) {
  const r = roundOf(isHost);
  const players = playersOf(isHost);
  const myId = myIdOf(isHost);
  const nameOf = (id) => nameIn(players, id);
  const o = outcome(r);
  const v = verdictText(r, o, myId, nameOf, 'reveal');
  const multi = r.impostors.length > 1;
  const wasMe = r.impostors.includes(myId);
  const decider = isHost || r.judge === myId;
  const score = isHost ? scoreFor(S.host) : S.view.score;
  const kind = o.stolen ? 'stolen' : o.verdict || 'none';
  return `
  <section class="screen screen--reveal" data-round="${r.n}">
    <header class="top"><h1 class="title">Rodada ${r.n}</h1>${menuButton()}</header>
    ${verdictBlock(v, kind)}
    ${impostorSlip(r, players, myId)}
    <div class="paper tilt-l drop drop--late"><div class="slip">
      <span class="face-label">${r.similar ? 'A palavra da roda era' : 'A palavra era'}</span>
      <span class="word" data-word data-fit>${esc(r.word)}</span>
      ${r.similar && r.impWord ? `<span class="slip-small imp-word">${multi ? 'os impostores tinham' : 'o impostor tinha'} <span data-imp-word>${esc(r.impWord)}</span></span>` : ''}
      ${r.judge ? `<span class="slip-small" data-chosen-by>escolhida por ${esc(r.judge === myId ? 'você' : nameOf(r.judge))}</span>` : ''}
    </div></div>
    ${!v && wasMe ? `<p class="lead">${multi ? 'Você era um dos impostores.' : 'Você era o impostor.'} Enganou a roda?</p>` : ''}
    ${guessesBlock(r, o, players, myId, decider)}
    ${o.rows.length ? tallySlip(r, o, players, myId) : ''}
    ${score ? `<section>
      <h2 class="section-title">Placar</h2>
      ${scoreSlip(score, myId, { delta: true })}
    </section>` : ''}
    ${isHost
      ? `<div class="actions">
           <button class="btn btn-primary" type="button" data-act="start" ${S.host.players.length < minPlayers(S.host) ? 'disabled' : ''}>Próxima rodada</button>
           <button class="btn btn-ghost" type="button" data-act="lobby">Sala e QR code</button>
         </div>`
      : `<p class="muted foot">${r.participants.includes(myId) ? `Esperando ${esc(S.view.host.name)} começar a próxima rodada.` : `Você entra na próxima rodada, quando ${esc(S.view.host.name)} começar.`}</p>
         ${guestAds.reveals() >= 2 ? appInvite('reveal') : ''}`}
  </section>`;
}

// Modo juiz, antes da palavra existir: o juiz escreve, os outros esperam.
function viewChoosing(isHost) {
  const r = isHost ? S.host.round : S.view.round;
  const players = isHost ? S.host.players : S.view.players;
  const myId = isHost ? S.host.id : S.me.id;
  if (r.judge === myId) return viewJudgePick(isHost, r);
  const judge = players.find((p) => p.id === r.judge);
  const note = judge && !judge.on
    ? `${esc(judge.name)} está sem conexão.${isHost ? ' Dá pra sortear outra pessoa.' : ''}`
    : 'Quando a palavra estiver pronta, ela aparece aqui.';
  return `
  <section class="screen screen--choosing" data-round="${r.n}">
    <header class="top"><h1 class="title">Rodada ${r.n}</h1>${menuButton()}</header>
    <div class="paper tilt-r"><div class="slip slip--judge">
      <span class="face-label">Juiz da rodada</span>
      <span class="slip-big" data-judge data-fit>${esc(judge?.name ?? 'alguém')}</span>
      <span class="slip-small">está escolhendo a palavra…</span>
    </div></div>
    <p class="muted">${note}</p>
    ${isHost
      ? `<div class="actions">
           <button class="btn btn-ghost" type="button" data-act="judge-redraw">Sortear outro juiz</button>
           <button class="btn btn-ghost" type="button" data-act="lobby">Sala e QR code</button>
         </div>`
      : ''}
  </section>`;
}

function viewJudgePick(isHost, r) {
  const similar = isHost ? similarOn(S.host) : !!S.view.similar;
  const hint = !similar && (isHost ? !!S.host.settings.hint : S.view.hint !== false);
  const sent = !isHost && S.me.judgeWord?.n === r.n && S.me.judgeWord?.draw === r.draw;
  const form = sent
    ? `<p class="lead" data-sent>Palavra enviada. Começando a rodada…</p>`
    : `<form class="stack" data-form="judge" novalidate>
        <label class="field">
          <span class="field-label">${similar ? 'A palavra da roda' : 'A palavra'}</span>
          <input id="palavra" name="palavra" maxlength="30" required autocomplete="off" autocapitalize="sentences"
            spellcheck="false" enterkeyhint="${hint || similar ? 'next' : 'send'}" placeholder="${similar ? 'Ex.: carro' : 'Ex.: pipoca'}">
        </label>
        ${similar
          ? `<label class="field">
              <span class="field-label">A palavra do impostor, parecida</span>
              <input id="palavra-impostor" name="impostor" maxlength="30" required autocomplete="off" autocapitalize="sentences"
                spellcheck="false" enterkeyhint="send" placeholder="Ex.: ônibus">
            </label>`
          : ''}
        ${hint
          ? `<label class="field">
              <span class="field-label">Tema, a dica pro impostor (opcional)</span>
              <input id="tema" name="tema" maxlength="24" autocomplete="off" autocapitalize="sentences"
                enterkeyhint="send" placeholder="Ex.: comida">
            </label>`
          : ''}
        <button class="link" type="button" data-act="suggest">${similar ? 'Sugerir as duas palavras' : 'Sugerir uma palavra'}</button>
        <button class="btn btn-primary" type="submit">Mandar pra roda</button>
      </form>`;
  return `
  <section class="screen screen--judge" data-round="${r.n}">
    <header class="top"><h1 class="title">Rodada ${r.n}</h1>${menuButton()}</header>
    <div class="paper tilt-l"><div class="slip slip--judge">
      <span class="slip-big" data-fit>Você é o juiz</span>
      <span class="slip-small">desta rodada</span>
    </div></div>
    <p class="muted">${similar ? 'Escreva a palavra da roda e uma parecida pro impostor.' : 'Escreva a palavra da rodada.'} Você fica de fora: não recebe palavra nem vota, mas vai saber quem é o impostor.</p>
    ${form}
    ${sent ? '' : `<button class="btn btn-ghost" type="button" data-act="judge-pass">Passar pra outra pessoa</button>`}
  </section>`;
}

function viewWait() {
  const v = S.view;
  const r = v.round;
  const midRound = (r?.phase === 'playing' || r?.phase === 'voting') && !r.participants.includes(S.me.id);
  const lead = midRound
    ? `${r.phase === 'voting' ? 'A rodada está na votação.' : 'A rodada já começou.'} Você entra na próxima.`
    : Number.isInteger(v.limit) && v.limit > 0
      ? `Você está na roda. A sala grátis vai até ${v.limit} pessoas e agora tem ${v.players.length}. Esperando ${esc(v.host.name)} liberar a sala ou tirar alguém.`
      : `Você está na roda. Quando ${esc(v.host.name)} começar a rodada, sua palavra aparece aqui.`;
  return `
  <section class="screen screen--wait">
    <header class="top"><h1 class="title">Sala de ${esc(v.host.name)}</h1>${menuButton()}</header>
    <p class="lead" data-wait>${lead}</p>
    <section>
      <h2 class="section-title">Na roda <span class="count">${v.players.length}</span></h2>
      ${rosterSlip(v.players, S.me.id, false)}
    </section>
  </section>`;
}

function viewMessage(title, body, primary, secondary, extra = '') {
  return `
  <section class="screen screen--msg">
    <div class="paper tilt-l"><div class="slip slip--msg">
      <span class="slip-big" data-fit>${title}</span>
      ${body ? `<span class="slip-small">${body}</span>` : ''}
    </div></div>
    <div class="actions">
      ${primary ? `<button class="btn btn-primary" type="button" data-act="${primary.act}">${primary.label}</button>` : ''}
      ${secondary ? `<button class="btn btn-ghost" type="button" data-act="${secondary.act}">${secondary.label}</button>` : ''}
    </div>
    ${extra}
  </section>`;
}

// ---------- num celular só ----------

// Quem está na roda e quem já saiu (pra rodada antiga ainda mostrar o nome certo).
function localPeople() {
  const G = S.local;
  const gone = Object.entries(G.names).filter(([id]) => !G.players.some((p) => p.id === id)).map(([id, name]) => ({ id, name }));
  return [...G.players, ...gone];
}


function localRoster(G, editable) {
  const items = G.players.map((p, i) => `<li${pcStyle(p.c)}><span class="dot" aria-hidden="true"></span><span class="nm">${i + 1}. ${esc(p.name)}</span>${editable ? `<button class="x" type="button" data-act="local-del" data-id="${esc(p.id)}" aria-label="Tirar ${esc(p.name)} da roda">tirar</button>` : ''}</li>`);
  if (!items.length) return '<p class="muted">Ninguém na roda ainda.</p>';
  return `<div class="paper"><ul class="slip slip--list" aria-label="Pessoas na roda" data-local-roster>${items.join('')}</ul></div>`;
}

function viewLocalSetup() {
  const G = S.local;
  const n = G.players.length;
  const busy = L.busy(G);
  const missing = Math.max(0, L.LOCAL_MIN - n);
  const maxImp = L.maxImpFor(G);
  const s = G.settings;
  const imp = Math.min(s.impostors, maxImp);
  const level = levelOf(s.level);
  const score = L.scoreTable(G);
  const full = n >= L.LOCAL_MAX;
  const impNote = maxImp === 1 ? 'Com 6 pessoas ou mais, dá pra ter 2.' : maxImp === 2 ? 'Com 9 pessoas ou mais, dá pra ter 3.' : '';
  const r = G.round;
  let actions;
  if (busy) {
    actions = '<button class="btn btn-primary" type="button" data-act="local-game">Voltar pra rodada</button>';
  } else {
    const label = missing ? (missing === 1 ? 'Falta 1 pessoa' : `Faltam ${missing} pessoas`) : r ? 'Próxima rodada' : 'Começar rodada';
    actions = `<button class="btn btn-primary" type="button" data-act="local-start" ${missing ? 'disabled' : ''}>${label}</button>
      ${r ? `<button class="btn btn-ghost" type="button" data-act="local-game">Ver resultado da rodada ${r.n}</button>` : ''}`;
  }
  return `
  <section class="screen screen--lobby" data-local>
    <header class="top"><h1 class="title">Num celular só</h1>${menuButton()}</header>
    <p class="muted">O celular passa de mão em mão. Escreva os nomes na ordem em que vocês estão sentados.</p>
    <section>
      <h2 class="section-title">Na roda <span class="count">${n}</span></h2>
      ${localRoster(G, !busy)}
      ${busy ? '<p class="row-sub note">A rodada está no meio. A roda muda quando ela acabar.</p>'
        : full ? `<p class="row-sub note">A roda já tem ${L.LOCAL_MAX} pessoas, o máximo.</p>`
          : `<form class="stack add-row" data-form="local-add" novalidate>
          <label class="field">
            <span class="field-label">Nome</span>
            <input id="local-nome" name="nome" maxlength="20" required autocomplete="off" autocapitalize="words" enterkeyhint="done" placeholder="Quem mais está na roda?">
          </label>
          <button class="btn btn-ghost" type="submit">Pôr na roda</button>
        </form>`}
    </section>
    ${score ? `<section>
      <h2 class="section-title">Placar <span class="count">${score.rounds} ${score.rounds === 1 ? 'rodada' : 'rodadas'}</span></h2>
      ${scoreSlip(score, null)}
    </section>` : ''}
    <section class="settings" aria-label="Ajustes da rodada">
      ${themeRow(s)}
      <div>
        <h2 class="section-title">Dificuldade</h2>
        <div class="chips" role="group" aria-label="Dificuldade das palavras">
          ${LEVELS.map((l) => chip('level', l.id, l.label, level === l.id, 'data-act="level" data-level', 'chip--level')).join('')}
        </div>
        <p class="row-sub level-note">${LEVELS.find((l) => l.id === level).note}</p>
      </div>
      <div class="row">
        <div><span class="row-title">Impostores</span>${impNote ? `<span class="row-sub">${impNote}</span>` : ''}</div>
        <div class="stepper">
          <button type="button" data-act="imp" data-d="-1" aria-label="Menos impostores" ${imp <= 1 ? 'disabled' : ''}>−</button>
          <output aria-live="polite">${imp}</output>
          <button type="button" data-act="imp" data-d="1" aria-label="Mais impostores" ${imp >= maxImp ? 'disabled' : ''}>+</button>
        </div>
      </div>
      <label class="row">
        <span><span class="row-title">Impostor com palavra parecida${lockNote('mode', 'similar')}</span><span class="row-sub">Recebe uma palavra parecida (ônibus em vez de carro) e não sabe que é o impostor.</span></span>
        <input class="switch" type="checkbox" data-act="similar" ${lockAttr('mode', 'similar')} ${s.similar ? 'checked' : ''}>
      </label>
      ${s.similar ? '' : `<label class="row">
        <span><span class="row-title">Dica pro impostor</span><span class="row-sub">Ele fica sabendo o tema da palavra.</span></span>
        <input class="switch" type="checkbox" data-act="hint" ${s.hint ? 'checked' : ''}>
      </label>`}
      <div>
        <h2 class="section-title">Votação</h2>
        <div class="chips" role="group" aria-label="Como votar">
          <button class="chip" type="button" data-act="local-vote-mode" data-mode="phone" aria-pressed="${s.vote === 'phone'}">No celular, escondido</button>
          <button class="chip" type="button" data-act="local-vote-mode" data-mode="point" aria-pressed="${s.vote === 'point'}">Apontar o dedo</button>
        </div>
        <p class="row-sub level-note">${s.vote === 'point'
          ? 'Todo mundo aponta junto pra quem acha que é o impostor, e alguém marca no celular.'
          : 'O celular passa de novo e cada um vota sem ninguém ver.'}</p>
      </div>
      <div>
        <h2 class="section-title">Cronômetro</h2>
        <div class="chips" role="group" aria-label="Tempo da rodada">
          ${L.TIMERS.map((t) => `<button class="chip" type="button" data-act="local-timer" data-t="${t}" aria-pressed="${s.timer === t}">${TIMER_LABEL[t]}</button>`).join('')}
        </div>
      </div>
    </section>
    <div class="actions actions--sticky">${actions}</div>
  </section>`;
}

// "Passe o celular para Fulano": não mostra nada de ninguém até a pessoa confirmar.
function localPass(r, who, what, done) {
  const name = esc(S.local.names[who] ?? 'alguém');
  return `
  <section class="screen screen--msg" data-pass="${esc(who)}">
    <header class="top"><h1 class="title">Rodada ${r.n}</h1>${menuButton()}</header>
    <div class="paper tilt-l"><div class="slip slip--msg">
      <span class="slip-small">Passe o celular para</span>
      <span class="slip-big" data-fit data-pass-name>${name}</span>
      <span class="slip-small">${what}</span>
    </div></div>
    <p class="muted" data-progress>${done}</p>
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-ready">Sou ${name}</button>
    </div>
  </section>`;
}

function viewLocalCard(r, who) {
  const name = S.local.names[who];
  const last = r.at === r.participants.length - 1;
  return `
  <section class="screen screen--round" data-round="${r.n}" data-card-of="${esc(who)}">
    <header class="top"><h1 class="title">${esc(name)}, sua carta</h1></header>
    ${secretSlip(L.cardFor(r, who), r.n, localPeople())}
    <p class="muted">Segure o papel pra ver e solte pra esconder. Depois, passe o celular.</p>
    ${r.similar ? '<p class="muted">Alguém recebeu uma palavra parecida e não sabe que é o impostor. Pode ser você.</p>' : ''}
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-seen">${last ? 'Já vi. Começar a rodada' : 'Já vi. Passar adiante'}</button>
    </div>
  </section>`;
}

function viewLocalPlaying(r) {
  const G = S.local;
  const nImp = r.impostors.length;
  return `
  <section class="screen screen--round" data-round="${r.n}">
    <header class="top"><h1 class="title">Rodada ${r.n}</h1>${menuButton()}</header>
    <div class="stack-tight">
      <p class="first" data-first>Quem começa: ${esc(G.names[r.first])}.</p>
      <p class="muted">Cada um fala uma palavra ligada à sua, seguindo a roda. Depois de uma ou duas voltas, votem.</p>
      ${nImp > 1 ? `<p class="muted">Nesta rodada são ${nImp} impostores.</p>` : ''}
      ${r.similar ? '<p class="muted">Alguém recebeu uma palavra parecida e não sabe que é o impostor.</p>' : ''}
    </div>
    ${timerBlock(r, 'local-timer-go')}
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-vote">${r.vote === 'point' ? 'Hora de apontar' : 'Votar'}</button>
      <button class="link" type="button" data-act="local-skip">Revelar sem votar</button>
    </div>
  </section>`;
}

function localBallot(r, voter, q, hint) {
  const players = localPeople();
  const limit = L.voteLimit(r);
  const multi = limit > 1;
  const pick = S.localPick;
  const full = multi && pick.length >= limit;
  const options = r.participants.filter((id) => id !== voter);
  return `<div class="paper paper--peek">${eFace('desconfiado', 'e-peek')}<div class="slip slip--vote">
      <p class="vote-q" id="vote-q">${q}</p>
      <ul class="vote-list" role="${multi ? 'group' : 'radiogroup'}" aria-labelledby="vote-q">
        ${options.map((id) => {
          const on = pick.includes(id);
          const off = full && !on;
          return `<li><button type="button" class="vote-opt${pcClass(players, id)}"${pcOf(players, id)} role="${multi ? 'checkbox' : 'radio'}" aria-checked="${on}"${off ? ' aria-disabled="true"' : ''} data-act="local-pick" data-id="${esc(id)}"><span class="nm">${esc(nameIn(players, id))}</span></button></li>`;
        }).join('')}
      </ul>
    </div></div>
    <p class="muted">${hint}</p>`;
}

function viewLocalVote(r, who) {
  const name = esc(S.local.names[who]);
  const limit = L.voteLimit(r);
  const q = limit > 1 ? `${name}, quem são os impostores?` : `${name}, quem é o impostor?`;
  return `
  <section class="screen screen--vote" data-round="${r.n}" data-voter="${esc(who)}">
    <header class="top"><h1 class="title">Votação da rodada ${r.n}</h1></header>
    ${localBallot(r, who, q, limit > 1 ? `Circule até ${limit} nomes. Ninguém mais vê o seu voto.` : 'Ninguém mais vê o seu voto.')}
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-confirm" ${S.localPick.length ? '' : 'disabled'}>Confirmar voto</button>
    </div>
  </section>`;
}

function viewLocalPoint(r) {
  const limit = L.voteLimit(r);
  const q = limit > 1 ? `Em quem a roda apontou? (até ${limit})` : 'Em quem a roda apontou?';
  return `
  <section class="screen screen--vote" data-round="${r.n}" data-pointing>
    <header class="top"><h1 class="title">Rodada ${r.n}: apontem!</h1>${menuButton()}</header>
    <p class="lead">Contem até três e apontem todos juntos pra quem acham que é ${limit > 1 ? 'impostor' : 'o impostor'}.</p>
    ${localBallot(r, null, q, 'Marque quem levou mais dedos. Se ficou dividido, é empate.')}
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-confirm">${S.localPick.length ? 'Confirmar' : 'Deu empate'}</button>
      <button class="link" type="button" data-act="local-skip">Revelar sem votar</button>
    </div>
  </section>`;
}

function localVerdict(r, phase) {
  const players = localPeople();
  const nameOf = (id) => nameIn(players, id);
  if (phase === 'guess') {
    const view = { ...r, guesses: {}, guessed: Object.keys(r.guesses || {}) };
    return verdictBlock(verdictText(view, outcome(view), null, nameOf, 'guess'), 'guess');
  }
  const o = outcome(r);
  return verdictBlock(verdictText(r, o, null, nameOf, 'reveal'), o.stolen ? 'stolen' : o.verdict || 'none');
}

function viewLocalGuessPass(r, who) {
  const name = esc(S.local.names[who]);
  return `
  <section class="screen screen--guess" data-round="${r.n}">
    <header class="top"><h1 class="title">Rodada ${r.n}</h1>${menuButton()}</header>
    ${localVerdict(r, 'guess')}
    ${impostorSlip(r, localPeople(), null)}
    <p class="lead">Passe o celular para ${name} chutar a palavra.</p>
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-ready">Sou ${name}</button>
      <button class="btn btn-ghost" type="button" data-act="local-show-word">Mostrar a palavra agora</button>
    </div>
  </section>`;
}

function viewLocalGuess(r, who) {
  return `
  <section class="screen screen--guess" data-round="${r.n}" data-guesser="${esc(who)}">
    <header class="top"><h1 class="title">${esc(S.local.names[who])}, seu palpite</h1></header>
    <form class="stack" data-form="local-guess" novalidate>
      <label class="field">
        <span class="field-label">${r.similar ? 'Qual era a palavra da roda?' : 'Qual era a palavra?'}</span>
        <input id="palpite" name="palpite" maxlength="30" required autocomplete="off" autocapitalize="sentences"
          spellcheck="false" enterkeyhint="send" placeholder="Seu palpite">
      </label>
      <p class="muted">${r.similar ? 'A sua palavra era parecida, mas não era a mesma. ' : ''}Você tem uma chance.</p>
      <button class="btn btn-primary" type="submit">Chutar</button>
    </form>
  </section>`;
}

function viewLocalReveal(r) {
  const G = S.local;
  const players = localPeople();
  const o = outcome(r);
  const multi = r.impostors.length > 1;
  const score = L.scoreTable(G);
  return `
  <section class="screen screen--reveal" data-round="${r.n}">
    <header class="top"><h1 class="title">Rodada ${r.n}</h1>${menuButton()}</header>
    ${localVerdict(r, 'reveal')}
    ${impostorSlip(r, players, null)}
    <div class="paper tilt-l drop drop--late"><div class="slip">
      <span class="face-label">${r.similar ? 'A palavra da roda era' : 'A palavra era'}</span>
      <span class="word" data-word data-fit>${esc(r.word)}</span>
      ${r.similar && r.impWord ? `<span class="slip-small imp-word">${multi ? 'os impostores tinham' : 'o impostor tinha'} <span data-imp-word>${esc(r.impWord)}</span></span>` : ''}
    </div></div>
    ${guessesBlock(r, o, players, null, true)}
    ${o.rows.length && !r.pointed ? tallySlip(r, o, players, null) : ''}
    ${score ? `<section>
      <h2 class="section-title">Placar</h2>
      ${scoreSlip(score, null, { delta: true })}
    </section>` : ''}
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-start" ${L.canStart(G) ? '' : 'disabled'}>Próxima rodada</button>
      <button class="btn btn-ghost" type="button" data-act="local-setup">Mudar roda e opções</button>
    </div>
  </section>`;
}

function localScreen() {
  const G = S.local;
  const r = G.round;
  if (!r || S.localView === 'setup') return ['l-setup', viewLocalSetup()];
  const who = L.holder(r);
  if (r.phase === 'pass') {
    if (!S.localReady) return [`l-pass-${r.n}-${r.at}`, localPass(r, who, `pra ver a carta. Só ${esc(G.names[who] ?? 'essa pessoa')} pode olhar.`, `${r.at} de ${r.participants.length} já viram a carta.`)];
    return [`l-card-${r.n}-${r.at}`, viewLocalCard(r, who)];
  }
  if (r.phase === 'playing') return [`l-play-${r.n}`, viewLocalPlaying(r)];
  if (r.phase === 'voting') {
    if (!S.localReady) return [`l-vpass-${r.n}-${r.at}`, localPass(r, who, 'pra votar escondido.', `${r.at} de ${r.participants.length} já votaram.`)];
    return [`l-vote-${r.n}-${r.at}`, viewLocalVote(r, who)];
  }
  if (r.phase === 'pointing') return [`l-point-${r.n}`, viewLocalPoint(r)];
  if (r.phase === 'guess') {
    if (!S.localReady) return [`l-gpass-${r.n}-${r.at}`, viewLocalGuessPass(r, who)];
    return [`l-guess-${r.n}-${r.at}`, viewLocalGuess(r, who)];
  }
  return [`l-reveal-${r.n}`, viewLocalReveal(r)];
}

// Quem está digitando o nome não perde o que escreveu pro aviso de sala não achada.
function typingName() {
  const el = document.getElementById('nome');
  return !!el && (document.activeElement === el || el.value !== (store.get(NAME_KEY) || ''));
}

function playerScreen() {
  const v = S.view;
  if (!S.me) return ['loading', viewMessage('Abrindo o convite…', '')];
  if (!v && S.searchSlow && !typingName()) {
    return S.conn === 'online'
      ? ['notfound', viewMessage('Não achei essa sala', 'Ela pode ter sido encerrada, ou o celular de quem criou está sem internet ou com o jogo fechado. Peça pra mostrar o QR code de novo.', { act: 'retry', label: 'Tentar de novo' }, { act: 'leave', label: 'Ir pro início' })]
      : ['notfound-off', viewMessage('Sem conexão', 'Não consegui chegar na sala. Confira a internet do seu celular e tente de novo.', { act: 'retry', label: 'Tentar de novo' }, { act: 'leave', label: 'Ir pro início' })];
  }
  if (!S.me.joined) return ['join', viewJoin()];
  if (!v) return ['loading', viewMessage('Entrando na sala…', 'Conectando com o celular de quem criou a sala.')];
  if (v.closed) {
    return ['closed', viewMessage('A sala foi encerrada', `${esc(v.host?.name || 'Quem criou a sala')} encerrou o jogo.`, { act: 'leave', label: 'Voltar ao início' }, null, appInvite('closed'))];
  }
  if (v.kicked?.includes(S.me.id)) {
    return ['kicked', viewMessage('Você saiu da roda', `${esc(v.host.name)} tirou você da sala.`, { act: 'rejoin', label: 'Entrar de novo' }, { act: 'leave', label: 'Voltar ao início' })];
  }
  if (v.moved?.includes(S.me.id)) {
    return ['moved', viewMessage('Você voltou por outro celular', 'Seu lugar na roda passou pro outro celular. Se quiser jogar por este também, entre como pessoa nova.', { act: 'rejoin', label: 'Entrar como pessoa nova' }, { act: 'leave', label: 'Voltar ao início' })];
  }
  if (S.me.seat && !v.players?.some((p) => p.id === S.me.id)) {
    const host = esc(v.host?.name || 'Quem criou a sala');
    return ['seat-wait', viewMessage(`Esperando ${host} confirmar`, `${host} confirma no celular que é você voltando pra rodada.`)];
  }
  const r = v.round;
  if (r?.phase === 'reveal') return [`reveal-${r.n}`, viewReveal(false)];
  if (r?.phase === 'guess') return [`guess-${r.n}`, viewGuess(false)];
  if (r?.phase === 'choosing') return [`choose-${r.n}-${r.draw}`, viewChoosing(false)];
  if (r && r.participants.includes(S.me.id)) {
    if (r.phase === 'voting') return [`vote-${r.n}`, viewVote(false)];
    if (r.phase === 'playing') return [`round-${r.n}`, viewRound(false)];
  }
  return ['wait', viewWait()];
}

function currentView() {
  if (S.ageAsk) return ['age', viewAge()];
  if (S.invalid) {
    return ['invalid', viewMessage('Esse convite não abre', 'Peça pra quem criou a sala mostrar o QR code de novo.', { act: 'leave', label: 'Ir pro início' })];
  }
  // No site, fora de uma sala, só o convite pra baixar o app (nunca a sala de quem cria nem o modo de um celular).
  if (guestOnlySite() && S.mode !== 'player') return ['site', viewSite()];
  if (S.mode === 'host') {
    const r = S.host.round;
    if (r && S.hostView === 'round') {
      if (r.phase === 'reveal') return [`h-reveal-${r.n}`, viewReveal(true)];
      if (r.phase === 'guess') return [`h-guess-${r.n}`, viewGuess(true)];
      if (r.phase === 'voting') return [`h-vote-${r.n}`, viewVote(true)];
      if (r.phase === 'choosing') return [`h-choose-${r.n}-${r.draw}`, viewChoosing(true)];
      return [`h-round-${r.n}`, viewRound(true)];
    }
    return ['h-lobby', viewLobby()];
  }
  if (S.mode === 'player') return playerScreen();
  if (S.mode === 'local') return localScreen();
  return ['home', viewHome()];
}

let lastHtml = '';
let lastKey = '';

function render() {
  const [key, html] = currentView();
  if (html !== lastHtml) {
    // Preserva o que a pessoa estava digitando quando a tela se atualiza.
    const typed = {};
    app.querySelectorAll('input[id]:not([type=checkbox])').forEach((i) => (typed[i.id] = i.value));
    const active = document.activeElement;
    const focusId = active && app.contains(active) ? active.id : '';
    const sel = focusId && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;

    app.innerHTML = html;
    lastHtml = html;

    for (const [id, value] of Object.entries(typed)) {
      const el = document.getElementById(id);
      if (el) el.value = value;
    }
    if (focusId) {
      const el = document.getElementById(focusId);
      if (el) {
        el.focus({ preventScroll: true });
        if (sel) try { el.setSelectionRange(...sel); } catch { /* ok */ }
      }
    }
    if (key !== lastKey) window.scrollTo(0, 0);
    lastKey = key;
    fitText();
  }
  renderBanner();
  syncAdBanner();
}

// Banner do AdMob só nas telas de configuração (sala do QR e num celular só) e nunca com folha aberta:
// fica por cima da página, embaixo, e cobriria os botões da folha.
// Na sala do QR, só entre rodadas: o botão "Sala e QR code" abre a sala com a rodada ainda rolando.
// Some também com o teclado aberto (o banner sobe junto e fica colado no campo de nome).
function syncAdBanner() {
  const between = (lastKey === 'h-lobby' && (!S.host?.round || S.host.round.phase === 'reveal'))
    || (lastKey === 'l-setup' && !!S.local && !L.busy(S.local));
  const typing = !!document.activeElement?.matches?.('input:not([type=checkbox]), textarea');
  money.banner(between && !dlg.open && !typing);
}
app.addEventListener('focusin', syncAdBanner);
app.addEventListener('focusout', () => setTimeout(syncAdBanner, 0));

// Palavras grandes encolhem até a maior palavra caber na largura (em vez de quebrar no meio).
function fitText() {
  for (const el of app.querySelectorAll('[data-fit]')) {
    el.style.fontSize = '';
    let size = parseFloat(getComputedStyle(el).fontSize);
    for (let i = 0; i < 14 && el.scrollWidth > el.clientWidth + 1 && size > 18; i++) {
      size = Math.max(18, size * 0.92);
      el.style.fontSize = `${size}px`;
    }
  }
}

document.fonts?.ready.then(fitText);
let fitTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(fitTimer);
  fitTimer = setTimeout(fitText, 120);
});

function renderBanner() {
  let msg = '';
  let alert = false;
  if (S.mode !== 'home' && S.mode !== 'local' && !S.invalid && S.conn !== 'online') {
    msg = S.conn === 'connecting' ? 'Conectando…' : 'Sem conexão. Tentando de novo…';
    alert = S.conn !== 'connecting';
  } else if (S.mode === 'player' && S.me?.joined && S.view && !S.view.closed && S.hostOnline === false) {
    const away = Date.now() - (S.hostAwaySince || 0);
    const host = S.view.host.name;
    if (away >= HOST_AWAY_LONG) {
      msg = `O celular de ${host} está sem conexão há um tempo. Peça pra abrir o Migué de novo: a rodada continua de onde parou.`;
      alert = true;
    } else if (away >= HOST_AWAY_GRACE) {
      const phase = S.view.round?.phase;
      msg = phase === 'playing' || phase === 'voting' || phase === 'guess'
        ? `O celular de ${host} está sem conexão (tela apagada ou internet fraca). Podem seguir com as dicas: votos e palpites chegam quando o celular voltar.`
        : `O celular de ${host} está sem conexão (tela apagada ou internet fraca). O jogo segue quando o celular voltar.`;
    }
  }
  bannerEl.hidden = !msg;
  bannerEl.textContent = msg;
  bannerEl.classList.toggle('banner--alert', alert);
}

let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  // Frase longa fica mais tempo na tela (uns 15 caracteres por segundo).
  toastTimer = setTimeout(() => (toastEl.hidden = true), Math.min(7000, Math.max(2800, String(msg).length * 65)));
}

// ---------- folhas (menus e confirmações) ----------

// Só uma folha por vez: abrir outra fecha a anterior como "cancelada" (sem isso, um toque
// na folha nova também respondia a antiga).
let closeSheet = null;
function sheet(html) {
  closeSheet?.(null);
  return new Promise((resolve) => {
    dlg.innerHTML = `<div class="sheet-body">${html}</div>`;
    // Não escuta o evento "close": ele chega atrasado e fecharia a próxima folha
    // aberta em seguida (ex.: menu -> confirmação).
    const finish = (value) => {
      if (closeSheet === finish) closeSheet = null;
      dlg.removeEventListener('click', onClick);
      dlg.removeEventListener('cancel', onCancel);
      if (dlg.open) dlg.close();
      syncAdBanner();
      resolve(value);
    };
    closeSheet = finish;
    const onClick = (e) => {
      const b = e.target.closest('[data-ret]');
      if (b) finish(b.dataset.ret);
      else if (e.target === dlg) finish(null); // toque fora da folha
    };
    const onCancel = (e) => {
      e.preventDefault(); // tecla Esc / voltar
      finish(null);
    };
    dlg.addEventListener('click', onClick);
    dlg.addEventListener('cancel', onCancel);
    dlg.showModal();
    money.banner(false);
  });
}

const RULES = `
  <h2 class="sheet-title">Como jogar</h2>
  <ol class="rules">
    <li>Quem cria a sala mostra o QR code. Cada pessoa aponta a câmera do celular e entra com o nome.</li>
    <li>A cada rodada, todo mundo recebe a mesma palavra. Menos o impostor, que só fica sabendo que é o impostor. Ele dá o migué: finge que sabe a palavra pra não ser pego.</li>
    <li>Começando por quem o app indicar e seguindo a roda, cada um fala uma palavra ligada à sua, sem entregar demais.</li>
    <li>Depois de uma ou duas voltas, quem criou a sala abre a votação e cada um vota no celular em quem acha que é o impostor. Com 2 ou mais impostores, dá pra circular até esse número de nomes. Os votos ficam secretos até a revelação.</li>
    <li>Os mais votados (um por impostor) são os acusados. Se o acusado for o impostor, a roda acertou. Empate é ponto pro impostor.</li>
    <li>O impostor pego ainda pode roubar a vitória: ele chuta a palavra no celular antes de ela aparecer pra todo mundo.</li>
  </ol>
  <p><strong>Palavra parecida:</strong> com essa opção ligada, o impostor recebe uma palavra parecida com a da roda (ônibus em vez de carro) e não sabe que é o impostor.</p>
  <p><strong>Placar:</strong> voto certo num impostor vale ${POINTS.correct}, impostor que escapa vale ${POINTS.escaped} e impostor pego que acerta a palavra vale ${POINTS.stole}.</p>
  <p><strong>Num celular só:</strong> sem internet e sem QR code. Escreva os nomes da roda e passe o celular: cada um segura o papel pra ver a própria carta. Na hora de votar, o celular passa de novo pra cada um votar escondido, ou todo mundo aponta junto pra quem acha que é o impostor.</p>
  <p><strong>Com juiz:</strong> a cada rodada alguém é sorteado pra escrever a palavra e fica de fora. O juiz não recebe palavra e não vota, mas sabe quem é o impostor. Todo mundo é juiz uma vez antes de alguém repetir.</p>
`;

// Política de privacidade: no site é a página ao lado; no app, a do site público (abre no navegador).
const privacyUrl = () => new URL('privacidade.html', siteBase().replace(/[?#].*$/, '')).href;

async function showRules() {
  const on = metrics.isOn();
  if (money.available() && !money.isPremium() && money.canBuy()) track('offer_view', { from: 'rules', promo: money.offer().promo });
  const ret = await sheet(`${RULES}
  <p><strong>Privacidade:</strong> o jogo não pede conta, e-mail nem localização. Pra melhorar o jogo, ele conta o uso sem saber quem é você (quantas rodadas, em qual modo), sem nomes e sem as palavras, e manda um relatório quando o app dá erro. <a class="tap-link" href="${esc(privacyUrl())}" target="_blank" rel="noopener">Política de privacidade</a></p>
  <button class="link" type="button" data-ret="stats">${on ? 'Não enviar estatísticas de uso' : 'Voltar a enviar estatísticas de uso'}</button>
  ${completeBlock()}
  <button class="btn btn-primary" type="button" data-ret="ok">Entendi</button>`);
  if (ret === 'stats') {
    metrics.setEnabled(!on);
    syncFirebase();
    toast(on ? 'Pronto, o jogo não envia mais estatísticas de uso.' : 'Pronto, as estatísticas de uso voltaram.');
  } else if (ret?.startsWith('buy')) buyComplete('rules', ret);
  else if (ret === 'restore') restoreComplete();
  else if (ret === 'adchoices') {
    if (!(await money.adChoices())) toast('Não deu pra abrir as opções de anúncios agora. Tente de novo com internet.');
  } else if (ret === 'age') changeAge();
}

const AGE_LABEL = { menos13: 'menos de 13 anos', '13a17': 'de 13 a 17 anos', '18mais': '18 anos ou mais' };

// Configuração salva com o antigo tema Festa +18 vira Festa (a idade decide a cada rodada se a bebida entra).
function dropAdultTheme() {
  const old = (st) => isAdultCat(st.cat) || (Array.isArray(st.cats) && st.cats.some(isAdultCat));
  const fixed = (st) => chosenCats(selOf(st)) ?? ALL.id;
  if (S.host && old(S.host.settings)) { Object.assign(S.host.settings, catSetting(fixed(S.host.settings))); saveHost(); schedulePublish(); }
  if (S.local && old(S.local.settings)) { L.setSetting(S.local, 'cats', fixed(S.local.settings)); saveLocal(); }
  render();
}

async function changeAge() {
  const cur = store.get(AGE_KEY);
  const ret = await sheet(`
    <h2 class="sheet-title">Faixa de idade</h2>
    <p>Usada só pra ajustar anúncios e estatísticas à sua idade.${AGE_LABEL[cur] ? ` Agora: ${AGE_LABEL[cur]}.` : ''}</p>
    <div class="stack">
      ${Object.entries(AGE_LABEL).map(([id, label]) => `<button class="btn btn-paper" type="button" data-ret="${id}">${label[0].toUpperCase()}${label.slice(1)}</button>`).join('')}
      <button class="link link--paper" type="button" data-ret="close">Fechar</button>
    </div>`);
  if (AGE_LABEL[ret]) {
    store.set(AGE_KEY, ret);
    if (ret === 'menos13') metrics.drop();
    syncFirebase();
    dropAdultTheme();
    toast(money.ageChanged()
      ? 'Pronto, faixa de idade atualizada. Os anúncios voltam quando você abrir o jogo de novo.'
      : 'Pronto, faixa de idade atualizada.');
  }
}

// Migué Completo fora do "Como jogar": tela inicial e menu da sala.
async function showComplete() {
  if (!money.isPremium() && money.canBuy()) track('offer_view', { from: 'menu', promo: money.offer().promo });
  const ret = await sheet(`
    <h2 class="sheet-title">Migué Completo</h2>
    ${completeBlock()}
    <button class="link link--paper" type="button" data-ret="close">Fechar</button>`);
  if (ret?.startsWith('buy')) buyComplete('menu', ret);
  else if (ret === 'restore') restoreComplete();
  else if (ret === 'adchoices') {
    if (!(await money.adChoices())) toast('Não deu pra abrir as opções de anúncios agora. Tente de novo com internet.');
  } else if (ret === 'age') changeAge();
}

// ---------- Migué Completo (só no app) ----------

function completeBlock() {
  if (!money.available()) return '';
  const choices = `${money.needsAdChoices() ? '<button class="link" type="button" data-ret="adchoices">Opções de anúncios</button>' : ''}
  <button class="link" type="button" data-ret="age">Mudar a faixa de idade</button>`;
  if (money.isPremium()) {
    return `<p data-complete><strong>Migué Completo:</strong> ativo neste celular. Sem anúncios, com todos os temas, níveis e modos, e sala com QR code sem limite. Obrigado!</p>
  <button class="link" type="button" data-ret="age">Mudar a faixa de idade</button>`;
  }
  // Enquanto a loja não estiver ligada (versão de teste), não oferece compra nem restaurar.
  if (!money.canBuy()) return choices;
  return `<div class="offer" data-complete>${offerBox()}</div>
  <button class="btn btn-paper" type="button" data-ret="buy:${esc(money.productNow())}">${esc(buyLabel())}</button>
  <button class="link" type="button" data-ret="restore">Restaurar compra</button>
  ${choices}`;
}

// Texto do botão de compra: com o preço quando há, senão sem número.
const buyLabel = () => {
  const p = money.price();
  return p ? `Comprar por ${p}` : 'Comprar o Migué Completo';
};

// O que vem no Migué Completo, com o preço da hora. Na promoção, o preço cheio aparece riscado
// e a data de fim aparece sempre (sem contagem regressiva).
function offerBox() {
  const o = money.offer();
  const free = freeTier(S.config);
  const max = money.qrMax();
  // Lançamento: o preço cheio ainda não foi cobrado, então não risca (CDC: "de" tem que ser preço real).
  // Promoções depois do lançamento: cheio riscado. Nos dois, a data de fim, sem contagem regressiva.
  // Sem o preço da loja fora do Brasil, não aparece número (nem riscado): a Play mostra antes de cobrar.
  const now = money.price();
  const full = money.fullPrice();
  const nowLine = now ? `<p class="offer-price" data-offer-price><strong>${esc(now)}</strong></p>` : '';
  let price = nowLine;
  if (o.promo && o.kind === 'sale') {
    price = `${now && full ? `<p class="offer-price" data-offer-price><s data-offer-full><span class="sr-only">de </span>${esc(full)}</s> <strong><span class="sr-only">por </span>${esc(now)}</strong></p>` : nowLine}
       ${now ? `<p class="offer-until" data-offer-until>${esc(o.label)} até ${o.until}.</p>` : ''}`;
  } else if (o.promo) {
    price = `${nowLine}
       ${now ? `<p class="offer-until" data-offer-until>${esc(o.label)} até ${o.until}.${full ? ` Depois, ${esc(full)}.` : ''}</p>` : ''}`;
  }
  return `<p class="offer-name">Migué Completo</p>
    ${price}
    <ul class="offer-perks">
      <li>Sem anúncios, também pra quem entra na sua sala pelo app</li>
      <li>Todos os ${shownCats().length} temas (no grátis são ${free.cats.filter((id) => shownCats().some((c) => c.id === id)).length}, mais um que muda toda semana)</li>
      <li>Níveis Difícil e Impossível</li>
      <li>Palavra parecida e modo juiz</li>
      <li>Sala com QR code pra mais de ${max} pessoas</li>
    </ul>
    <p class="muted">Pagamento único, sem assinatura. Vale pra sempre nesta conta da loja.</p>`;
}

// Vídeo com prêmio que não veio: sem internet ou o AdMob sem vídeo pra mandar agora.
const videoFailText = (res) => (res === 'offline'
  ? 'Sem internet pra carregar o vídeo. Conecte e tente de novo.'
  : 'Nenhum vídeo disponível agora. Tente de novo daqui a pouco.');

// Folha de oferta: compra, vídeo (quando faz sentido), restaurar e "Agora não".
// O botão de compra leva o produto mostrado (buy:<id>): se a promoção acabar antes do toque, não cobra outro preço.
function offerSheet({ title, lead = '', watch = '', from = '' }) {
  const buy = money.canBuy();
  if (buy) track('offer_view', { from, promo: money.offer().promo });
  return sheet(`
    <h2 class="sheet-title">${esc(title)}</h2>
    ${lead ? `<p>${esc(lead)}</p>` : ''}
    ${buy ? `<div class="offer" data-offer>${offerBox()}</div>` : ''}
    <div class="stack">
      ${buy ? `<button class="btn btn-primary" type="button" data-ret="buy:${esc(money.productNow())}">${esc(buyLabel())}</button>` : ''}
      ${watch ? `<button class="btn ${buy ? 'btn-paper' : 'btn-primary'}" type="button" data-ret="watch">${esc(watch)}</button>` : ''}
      ${buy ? '<button class="link link--paper" type="button" data-ret="restore">Restaurar compra</button>' : ''}
      <button class="link link--paper" type="button" data-ret="no">Agora não</button>
    </div>`);
}

// Depois do 2º anúncio entre partidas da sessão, uma vez: lembra que dá pra tirar os anúncios.
async function nudgeOffer() {
  const ret = await offerSheet({ title: 'Cansou dos anúncios?', lead: 'Com o Migué Completo, a próxima rodada já vem sem anúncio. E ainda libera o resto do jogo.', from: 'nudge' });
  if (ret?.startsWith('buy')) await buyComplete('nudge', ret);
  else if (ret === 'restore') await restoreComplete();
}

async function buyComplete(from = 'menu', ret = '') {
  const shown = ret.startsWith('buy:') ? ret.slice(4) : null;
  const res = await money.buy(from, shown);
  if (res === 'ok') toast('Pronto! O Migué Completo está ativo neste celular.');
  else if (res === 'changed') toast(money.price() ? `O preço mudou agora: o Migué Completo está por ${money.price()}. Confira e toque de novo.` : 'O preço mudou agora. Confira e toque de novo.');
  else if (res === 'pending') toast('Pagamento em análise na loja. O Migué Completo libera sozinho quando a loja confirmar.');
  else if (res === 'paid') toast('Pagamento recebido, mas o Completo ainda não liberou. Toque em Restaurar compra daqui a pouco; se não der, escreva pra jubart.contato@gmail.com.');
  else if (res === 'unavailable') toast('Não deu pra falar com a loja agora. Tente de novo com internet.');
  if (res === 'ok' && S.mode === 'host') schedulePublish(); // convidados param de esperar a sala liberar
  render();
  return res === 'ok';
}

async function restoreComplete() {
  const res = await money.restore();
  if (res === 'ok') {
    toast('Compra restaurada. O Migué Completo está ativo.');
    if (S.mode === 'host') schedulePublish();
  } else if (res === 'none') toast('Não achamos uma compra nesta conta da loja.');
  else toast('Não deu pra falar com a loja agora. Tente de novo com internet.');
  render();
}

// Sala com QR code acima do limite grátis: a pessoa escolhe compra, vídeo ou esperar.
async function unlockQr(n) {
  const max = money.qrMax();
  const ret = await offerSheet({
    title: `Sala com ${n} pessoas`,
    lead: `No grátis, a sala com QR code vai até ${max} pessoas. Pra começar com ${n}, compre o Migué Completo ou assista um vídeo que libera a sala até você fechar o app.`,
    watch: 'Assistir um vídeo e liberar a sala',
    from: 'qr_limit',
  });
  if (ret === 'watch') {
    const res = await money.watchForQr();
    if (res === 'ok') { toast('Sala liberada até você fechar o app.'); return true; }
    toast(res === 'cancelled' ? 'O vídeo fechou antes do fim, a sala continua no limite.' : videoFailText(res));
    return false;
  }
  if (ret?.startsWith('buy')) return buyComplete('qr_limit', ret);
  if (ret === 'restore') { await restoreComplete(); return !money.qrLocked(n); }
  toast('Pra começar sem liberar, toque em "tirar" em alguém da roda.');
  return false;
}

async function showLocalMenu() {
  const busy = L.busy(S.local);
  const ret = await sheet(`
    <h2 class="sheet-title">Num celular só</h2>
    <div class="stack">
      <button class="btn btn-paper" type="button" data-ret="score">Placar e prêmios</button>
      <button class="btn btn-paper" type="button" data-ret="rules">Como jogar</button>
      ${busy ? '' : '<button class="btn btn-paper" type="button" data-ret="setup">Mudar roda e opções</button>'}
      <button class="btn btn-paper" type="button" data-ret="home">Voltar ao início</button>
      <button class="btn btn-danger" type="button" data-ret="end">Encerrar o jogo</button>
      <button class="link link--paper" type="button" data-ret="close">Fechar</button>
    </div>`);
  if (ret === 'rules') showRules();
  else if (ret === 'score') showScore();
  else if (ret === 'setup') {
    S.localView = 'setup';
    render();
  } else if (ret === 'home') localExit(false);
  else if (ret === 'end') {
    const ok = await sheet(`
      <h2 class="sheet-title">Encerrar o jogo?</h2>
      <p>A roda, a rodada e o placar são apagados deste celular.</p>
      <div class="stack">
        <button class="btn btn-danger" type="button" data-ret="yes">Encerrar o jogo</button>
        <button class="link link--paper" type="button" data-ret="no">Continuar jogando</button>
      </div>`);
    if (ok === 'yes') localExit(true);
  }
}

async function showMenu() {
  if (S.mode === 'local') return showLocalMenu();
  const isHost = S.mode === 'host';
  const title = isHost ? 'Sua sala' : `Sala de ${esc(S.view?.host?.name || '')}`;
  const ret = await sheet(`
    <h2 class="sheet-title">${title}</h2>
    <div class="stack">
      <button class="btn btn-paper" type="button" data-ret="score">Placar e prêmios</button>
      <button class="btn btn-paper" type="button" data-ret="rules">Como jogar</button>
      ${money.canBuy() && !money.isPremium() ? '<button class="btn btn-paper" type="button" data-ret="complete">Migué Completo</button>' : ''}
      ${isHost
        ? `<button class="btn btn-paper" type="button" data-ret="share">Mandar convite por link</button>
           <button class="btn btn-danger" type="button" data-ret="end">Encerrar sala</button>`
        : '<button class="btn btn-danger" type="button" data-ret="leave">Sair da sala</button>'}
      <button class="link link--paper" type="button" data-ret="close">Fechar</button>
    </div>`);
  if (ret === 'rules') showRules();
  else if (ret === 'score') showScore();
  else if (ret === 'complete') showComplete();
  else if (ret === 'share') shareInvite();
  else if (ret === 'end') {
    const ok = await sheet(`
      <h2 class="sheet-title">Encerrar a sala?</h2>
      <p>Todo mundo sai e o QR code para de funcionar.</p>
      <div class="stack">
        <button class="btn btn-danger" type="button" data-ret="yes">Encerrar sala</button>
        <button class="link link--paper" type="button" data-ret="no">Continuar jogando</button>
      </div>`);
    if (ok === 'yes') endRoom();
  } else if (ret === 'leave') {
    const ok = await sheet(`
      <h2 class="sheet-title">Sair da sala?</h2>
      <p>Você sai da roda. Pra voltar, é só escanear o QR code de novo.</p>
      <div class="stack">
        <button class="btn btn-danger" type="button" data-ret="yes">Sair da sala</button>
        <button class="link link--paper" type="button" data-ret="no">Continuar jogando</button>
      </div>`);
    if (ok === 'yes') playerLeave();
  }
}

async function showScore() {
  const local = S.mode === 'local';
  const isHost = S.mode === 'host' || local;
  const score = local ? L.scoreTable(S.local) : isHost ? scoreFor(S.host) : S.view?.score;
  const myId = local ? null : isHost ? S.host.id : S.me?.id;
  const ret = await sheet(`
    <h2 class="sheet-title">Placar</h2>
    ${score
      ? `${scoreSlip(score, myId, { plain: true })}
         ${score.awards.length ? `<h3 class="sheet-sub">Prêmios da noite</h3>${awardsList(score)}` : ''}`
      : '<p>O placar começa quando a primeira rodada for revelada.</p>'}
    <h3 class="sheet-sub">Como ganha ponto</h3>
    ${POINTS_HELP}
    <div class="stack">
      ${isHost && score ? '<button class="btn btn-danger" type="button" data-ret="reset">Zerar placar</button>' : ''}
      <button class="btn btn-primary" type="button" data-ret="ok">Fechar</button>
    </div>`);
  if (ret === 'reset') {
    const ok = await sheet(`
      <h2 class="sheet-title">Zerar o placar?</h2>
      <p>Os pontos e os prêmios voltam pra zero. A sala e a roda continuam.</p>
      <div class="stack">
        <button class="btn btn-danger" type="button" data-ret="yes">Zerar placar</button>
        <button class="link link--paper" type="button" data-ret="no">Cancelar</button>
      </div>`);
    if (ok === 'yes') {
      if (local) {
        L.resetScore(S.local);
        saveLocal();
        render();
      } else resetScore();
    }
  }
}

async function confirmKick(id) {
  const name = esc(nameIn(S.host.players, id));
  const ok = await sheet(`
    <h2 class="sheet-title">Tirar ${name} da roda?</h2>
    <p>Essa pessoa para de receber palavras. Se quiser voltar, entra de novo pelo QR code.</p>
    <div class="stack">
      <button class="btn btn-danger" type="button" data-ret="yes">Tirar da roda</button>
      <button class="link link--paper" type="button" data-ret="no">Cancelar</button>
    </div>`);
  if (ok === 'yes') removePlayer(id, true);
}

// ================================================================
// Interação
// ================================================================

app.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const empty = (input) => {
    input?.focus();
    input?.classList.add('is-empty');
  };
  if (form.dataset.form === 'judge') {
    const input = form.elements.palavra;
    const word = cleanWord(input?.value);
    if (!word) return empty(input);
    const impInput = form.elements.impostor;
    const impWord = impInput ? cleanWord(impInput.value) : null;
    // Palavra parecida: a do impostor tem que existir e ser diferente da da roda.
    if (impInput && (!impWord || normalize(impWord) === normalize(word))) return empty(impInput);
    const button = form.querySelector('button[type=submit]');
    if (button) button.disabled = true;
    document.activeElement?.blur?.(); // fecha o teclado
    await submitWord(word, cleanWord(form.elements.tema?.value, 24), impWord);
    return;
  }
  if (form.dataset.form === 'local-add') {
    const input = form.elements.nome;
    const why = L.addPlayer(S.local, input?.value);
    if (why === 'empty') return empty(input);
    if (why === 'duplicate') {
      toast('Esse nome já está na roda.');
      return empty(input);
    }
    if (why) return; // roda cheia ou rodada no meio: a tela já avisa
    input.value = ''; // limpa antes de redesenhar, pra seguir escrevendo o próximo nome
    saveLocal();
    render();
    return;
  }
  if (form.dataset.form === 'local-guess') {
    const input = form.elements.palpite;
    const text = cleanWord(input?.value);
    if (!text) return empty(input);
    const { r, who } = localFor();
    document.activeElement?.blur?.();
    localStep(() => L.takeGuess(r, who, text));
    if (r.phase === 'reveal') buzz(60);
    return;
  }
  if (form.dataset.form === 'guess') {
    const input = form.elements.palpite;
    const text = cleanWord(input?.value);
    if (!text) return empty(input);
    const button = form.querySelector('button[type=submit]');
    if (button) button.disabled = true;
    document.activeElement?.blur?.();
    await submitGuess(text);
    return;
  }
  const input = form.elements.nome;
  const name = cleanName(input?.value);
  if (!name) {
    input?.focus();
    input?.classList.add('is-empty');
    toast('Escreva seu nome pra entrar na roda.');
    return;
  }
  const button = form.querySelector('button[type=submit]');
  if (button) button.disabled = true;
  if (form.dataset.form === 'create') {
    keepAwake();
    await hostCreate(name);
  } else if (form.dataset.form === 'join') {
    // Mesmo nome de quem caiu da rodada: é a pessoa voltando, assume o lugar dela.
    const same = openSeats(S.view).filter((p) => normalize(p.name) === normalize(name));
    await playerJoin(same.length === 1 ? same[0].name : name, same.length === 1 ? same[0].id : null);
  }
});

app.addEventListener('input', (e) => e.target.classList?.remove('is-empty'));

app.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-invite]');
  if (a) track('guest_invite_tap', { from: a.dataset.invite });
});

app.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  switch (el.dataset.act) {
    case 'rules': showRules(); break;
    case 'menu': showMenu(); break;
    case 'share': shareInvite(); break;
    case 'start': el.disabled = true; await startRound(); if (el.isConnected) el.disabled = false; break;
    case 'reveal': el.disabled = true; await revealRound(); break;
    case 'vote-open': el.disabled = true; await openVoting(); break;
    case 'reveal-word': el.disabled = true; await showWord(); break;
    case 'rule':
      if (S.mode === 'local') localStep(() => L.rule(S.local.round, el.dataset.id, el.dataset.ok === '1'));
      else await castRuling(el.dataset.id, el.dataset.ok === '1');
      break;
    case 'vote': await castVote(el.dataset.id); break;
    case 'round': S.hostView = 'round'; render(); break;
    case 'lobby': S.hostView = 'lobby'; render(); break;
    case 'temas': await pickThemes(); break;
    case 'level':
      if (el.hasAttribute('data-locked') && !(await unlockFeature('level', levelOf(el.dataset.level)))) { render(); break; }
      setSetting('level', levelOf(el.dataset.level));
      break;
    case 'imp': {
      const cur = S.mode === 'local' ? Math.min(S.local.settings.impostors, L.maxImpFor(S.local)) : Math.min(S.host.settings.impostors, maxImpFor(S.host));
      setSetting('impostors', cur + Number(el.dataset.d));
      break;
    }
    case 'local': track('mode_select', { mode: 'one_phone' }); localOpen(); break;
    case 'local-del': L.removePlayer(S.local, el.dataset.id); saveLocal(); render(); break;
    case 'local-vote-mode': localSetting('vote', el.dataset.mode); break;
    case 'local-timer': localSetting('timer', Number(el.dataset.t)); break;
    case 'timer': setSetting('timer', Number(el.dataset.t)); break;
    case 'timer-go': el.disabled = true; await startHostTimer(); break;
    case 'local-start': el.disabled = true; await localStart(); if (el.isConnected) el.disabled = false; break;
    case 'local-setup': S.localView = 'setup'; render(); break;
    case 'local-game': S.localView = 'game'; render(); break;
    case 'local-ready': S.localReady = true; S.localPick = []; render(); break;
    case 'local-seen': localStep(() => L.cardSeen(S.local.round)); break;
    case 'local-timer-go': localStep(() => L.startTimer(S.local.round)); break;
    case 'local-vote': localStep(() => L.openVoting(S.local.round)); break;
    case 'local-skip': localStep(() => L.skipVoting(S.local.round)); buzz(60); break;
    case 'local-pick': localPick(el.dataset.id); break;
    case 'local-confirm': el.disabled = true; localConfirmVote(); break;
    case 'local-show-word': localStep(() => L.showWord(S.local.round)); buzz(60); break;
    case 'kick': confirmKick(el.dataset.id); break;
    case 'suggest': suggestWord(); break;
    case 'judge-redraw': el.disabled = true; await redrawJudge(); break;
    case 'judge-pass': el.disabled = true; await passJudge(); break;
    case 'rejoin': holdRoom(true); await sendHello(true); break;
    case 'leave': await playerLeave(); break;
    case 'seat': {
      const seat = openSeats(S.view).find((p) => p.id === el.dataset.id);
      if (seat) { el.disabled = true; await playerJoin(seat.name, seat.id); }
      break;
    }
    case 'retry': location.reload(); break;
    case 'unlock': {
      el.disabled = true;
      if (S.host && money.qrLocked(S.host.players.length) && (await unlockQr(S.host.players.length))) await publishState();
      if (el.isConnected) el.disabled = false;
      render();
      break;
    }
    case 'complete': showComplete(); break;
    case 'age':
      store.set(AGE_KEY, el.dataset.age);
      if (el.dataset.age === 'menos13') metrics.drop();
      S.ageAsk = false;
      ageDone();
      render();
      break;
    default: break;
  }
});

app.addEventListener('change', async (e) => {
  const act = e.target.dataset?.act;
  if (act === 'hint') setSetting('hint', e.target.checked);
  if (act !== 'judge' && act !== 'similar') return;
  // Modo trancado: o interruptor volta e aparece a oferta. Liberou: liga.
  if (e.target.checked && e.target.hasAttribute('data-locked')) {
    e.target.checked = false;
    if (!(await unlockFeature('mode', act))) return render();
    return setSetting(act, true);
  }
  setSetting(act, e.target.checked);
});

// No formulário do juiz, o "próximo" do teclado vai pro campo seguinte.
app.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const order = ['palavra', 'palavra-impostor', 'tema'];
  const i = order.indexOf(e.target.id);
  if (i < 0) return;
  const next = order.slice(i + 1).map((id) => document.getElementById(id)).find(Boolean);
  if (next) {
    e.preventDefault();
    next.focus();
  }
});

// Carta secreta: segurar mostra; soltar esconde. Um toque rápido mostra por 3 segundos.
let holdStart = 0;
let holdTimer = null;
const openSlip = (el) => {
  clearTimeout(holdTimer);
  el.classList.add('is-open');
  el.setAttribute('aria-pressed', 'true');
  // Leitor de tela (TalkBack): com a carta aberta, o rótulo vira o que está escrito nela.
  const face = el.querySelector('.face, .slip-face, [data-face]');
  if (!el.dataset.label) el.dataset.label = el.getAttribute('aria-label') || '';
  const said = (face || el).textContent.replace(/\s+/g, ' ').trim();
  if (face && said) el.setAttribute('aria-label', said);
};
const closeSlip = (el) => {
  clearTimeout(holdTimer);
  el.classList.remove('is-open');
  el.setAttribute('aria-pressed', 'false');
  if (el.dataset.label) el.setAttribute('aria-label', el.dataset.label);
};

app.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('[data-slip]');
  if (!el) return;
  e.preventDefault();
  holdStart = performance.now();
  try { el.setPointerCapture(e.pointerId); } catch { /* ok */ }
  openSlip(el);
  keepAwake();
});

const endHold = (e) => {
  const el = e.target.closest?.('[data-slip]') || app.querySelector('[data-slip].is-open');
  if (!el) return;
  if (e.type === 'pointerup' && performance.now() - holdStart < 300) {
    holdTimer = setTimeout(() => closeSlip(el), 3000);
  } else {
    closeSlip(el);
  }
};
app.addEventListener('pointerup', endHold);
app.addEventListener('pointercancel', endHold);
app.addEventListener('contextmenu', (e) => {
  if (e.target.closest('[data-slip]')) e.preventDefault();
});
app.addEventListener('keydown', (e) => {
  if ((e.key === ' ' || e.key === 'Enter') && e.target.matches?.('[data-slip]')) {
    e.preventDefault();
    if (!e.repeat) openSlip(e.target);
  }
});
app.addEventListener('keyup', (e) => {
  if ((e.key === ' ' || e.key === 'Enter') && e.target.matches?.('[data-slip]')) {
    e.preventDefault();
    closeSlip(e.target);
  }
});

// Mantém a tela acesa durante o jogo (senão o celular trava e cai a conexão).
let wakeLock = null;
async function keepAwake() {
  if (!('wakeLock' in navigator) || wakeLock || document.visibilityState !== 'visible') return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => (wakeLock = null));
  } catch { /* sem suporte ou sem permissão */ }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') { metrics.flush({ keepalive: true }); return; }
  net?.nudge();
  if (S.mode !== 'home') keepAwake();
  // Tela acesa de novo no anfitrião: avisa a roda que voltou e manda o estado atual.
  if (S.mode === 'host' && net?.connected) hostOnConnect(net).catch(() => {});
  // Pagamento que estava em análise pode ter compensado (ou a compra foi feita em outro aparelho).
  money.refresh().then((on) => {
    if (!on) return;
    toast('Pronto! O Migué Completo está ativo neste celular.');
    if (S.mode === 'host') schedulePublish();
    render();
  }).catch(() => {});
});
window.addEventListener('online', () => net?.nudge());

// ================================================================
// Início
// ================================================================

// Só números e escolhas do jogo, nunca nomes nem a palavra.
function roundProps(mode, players, st = {}) {
  return {
    mode, players, theme: themeProp(chosenCats(selOf(st)) || []), n_themes: chosenCats(selOf(st))?.length || 0, level: st.level, impostors: st.impostors,
    similar: !!st.similar, hint: !!st.hint, timer: st.timer || 0, ...(st.vote ? { vote: st.vote } : {}), ...(st.judge ? { judge: true } : {}),
  };
}
function trackEnd(mode, r) {
  try {
    const o = outcome(r);
    track('round_end', { mode, result: o.stolen ? 'stolen' : o.verdict || 'none', players: asList(r.participants).length });
  } catch { /* rodada antiga sem os campos */ }
}

// A faixa de idade vem antes de tudo no app: os anúncios só começam depois da resposta.
let ageDone;
const ageAnswered = new Promise((resolve) => { ageDone = resolve; });

async function askAge() {
  if (!(isNative() && platform() === 'android') || store.get(AGE_KEY)) return ageDone();
  S.ageAsk = true;
  render();
  await ageAnswered;
}

// Idade pela Google Play (só no app Android). Não trava a abertura: até a resposta chegar, sem bebida.
// Se chegar com 18+ e este celular já está numa sala como convidado, avisa o anfitrião de novo.
async function checkPlayAge() {
  const r = await playAgeRange();
  const was = adultOk();
  playAdult = r.adult === true;
  if (!was && adultOk() && S.me?.joined && S.mode !== 'host') sendHello().catch(() => {});
}

async function boot() {
  await askAge();
  checkPlayAge().catch(() => {});
  syncFirebase();
  track('app_open', {});
  // No app, um convite que abriu o app chega como link: vira o # da página, como no site.
  if (isNative() && !location.hash) {
    const hash = await launchInvite();
    if (hash) history.replaceState(null, '', location.pathname + hash);
  }
  if (!(window.isSecureContext || isNative()) || !crypto?.subtle) {
    app.innerHTML = viewMessage('Abra pelo link seguro', 'O jogo precisa de uma conexão https para funcionar.');
    return;
  }
  const invite = parseInvite();
  const saved = store.get(HOST_KEY);
  const alive = !guestOnlySite() && saved?.room && Date.now() - saved.created < ROOM_TTL;
  if (saved && !alive) store.del(HOST_KEY);

  if (invite === 'invalid') {
    S.invalid = true;
    S.mode = 'player';
    render();
    return;
  }
  // Quem criou a sala abriu o próprio convite: volta pra sala.
  if (invite && alive && invite.room === saved.room) history.replaceState(null, '', location.pathname + location.search);

  if (invite && !(alive && invite.room === saved.room)) {
    S.mode = 'player';
    S.invite = invite;
    render();
    await playerOpen();
    if (S.me.joined) {
      keepAwake();
      holdRoom(true);
      rememberRoom(true);
    }
    return;
  }
  // O app fechou no meio de uma sala em que este aparelho era convidado: volta pra ela.
  const active = !alive && !invite && store.get(ACTIVE_KEY);
  if (active?.room && Date.now() - (active.at || 0) < ACTIVE_TTL) {
    const b = typeof active.broker === 'number' ? active.broker : encodeURIComponent(active.broker ?? '');
    history.replaceState(null, '', `${location.pathname}${location.search}#r=${active.room}&k=${active.key}&b=${b}`);
    const back = parseInvite();
    if (back && back !== 'invalid' && store.get(meKey(back.room))?.joined) {
      S.mode = 'player';
      S.invite = back;
      render();
      await playerOpen();
      keepAwake();
      holdRoom(true);
      return;
    }
    history.replaceState(null, '', location.pathname + location.search);
  }
  if (active) forgetRoom();
  if (!alive && !invite && !guestOnlySite()) {
    // Partida num celular só que ficou no meio (a tela recarregou): volta pra ela.
    const local = store.get(LOCAL_KEY);
    if (local?.kind === 'local' && local.round && local.round.phase !== 'reveal' && Date.now() - (local.touched || 0) < ROOM_TTL) {
      localOpen();
      return;
    }
  }
  if (alive) {
    S.mode = 'host';
    S.host = saved;
    delete S.host.brk; // intervalo de anúncio de antes do app fechar
    S.hostView = saved.round ? 'round' : 'lobby';
    await hostConnect();
    keepAwake();
    return;
  }
  render();
}

window.addEventListener('hashchange', () => location.reload());
followSystemBars();
// Convite aberto com o app já aberto: troca o # e a página recarrega na sala.
onInvite((hash) => { if (hash !== location.hash) location.hash = hash; });

// No app os arquivos já vêm dentro dele, então o service worker só roda no site.
if ('serviceWorker' in navigator && location.protocol === 'https:' && !isNative()) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Depois da primeira tela: loja e consentimento de anúncios (só no app).
// Não espera a sala conectar: sem internet, o consentimento fica pra quando o vídeo for pedido.
boot();
ageAnswered.then(() => setTimeout(() => { money.start().catch(() => {}); }, 800));

// Botão voltar do Android: fecha a folha aberta ou abre as opções, em vez de fechar o app no meio da partida.
onBackButton(() => {
  if (dlg.open) {
    dlg.dispatchEvent(new Event('cancel', { cancelable: true }));
    return;
  }
  if (S.ageAsk) return exitApp();
  if (S.mode === 'player' && (S.view?.closed || S.view?.kicked?.includes(S.me?.id) || S.view?.moved?.includes(S.me?.id) || (!S.view && S.searchSlow))) return playerLeave(false);
  if (S.mode === 'home' && !S.invalid) return exitApp();
  if (S.mode === 'player' && !S.me?.joined) return playerLeave(false);
  if (S.mode === 'host' && S.hostView === 'round') {
    S.hostView = 'lobby';
    render();
    return;
  }
  if (S.mode === 'local' && S.localView === 'setup' && !S.local?.round) return localExit(false);
  showMenu();
});
