// Anfitrião: cria a sala, sorteia a rodada, recebe votos e palpites e publica o estado.
import { seal, unseal, newRoomKey, importRoomKey, newKeyPair, deriveShared, randomId, randInt, shuffle } from '../services/net.js';
import { openRoom } from '../services/transport.js';
import { ALL, DEFAULT_LEVEL, poolFor, labelFor, levelOf } from '../game/words.js';
import { pairsFor, pairKey } from '../game/pairs.js';
import { asList, joinNames, normalize, guessMatches, guessersFor, scoreboard, awards } from '../game/rules.js';
import * as L from '../game/local.js';
import { guestOnlySite, siteBase, share, holdRoom } from '../services/native.js';
import { HOST_KEY, NAME_KEY, activeIds, buzz, cleanName, cleanWord, colorOf, dlg, esc, judgeOn, maxImpFor, maxImpostors, minPlayers, nameIn, nextColor, rolePool, similarOn, store, testBroker, uniqueName, voteLimit } from './core.js';
import { BREAK_MAX_MS, BREAK_MIN_MS, S, allowedCats, brkGuests, money, roundProps, rt, setConn, shared, track, trackEnd } from './state.js';
import { resetSession } from './player.js';
import { localSetting } from './local-game.js';
import { freeCheck } from './views/limits.js';
import { render, toast } from './render.js';
import { closeSheet, sheet } from './sheets.js';
import { nudgeOffer, unlockQr } from './premium.js';
import { getLang, t } from '../i18n/index.js';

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
    settings: { cat: ALL.id, level: DEFAULT_LEVEL, impostors: 1, hint: true, similar: false, timer: 0 },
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
  rt.roomKey = await importRoomKey(H.key);
  rt.session = randomId(6);
  const farewell = await seal(rt.roomKey, { t: 'host', on: false, hs: rt.session });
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
  rt.net = tr;
  if (H.broker == null) {
    H.broker = tr.server;
    saveHost();
  }
  render();
}

async function hostOnConnect(tr) {
  rt.net = tr;
  tr.send('host', await seal(rt.roomKey, { t: 'host', on: true, hs: rt.session }));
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
  if (!H || !rt.net) return;
  H.seq += 1;
  for (const p of H.players) if (!Number.isInteger(p.c)) p.c = nextColor(H.players); // salas antigas
  saveHost();
  const r = H.round;
  const state = {
    t: 'state',
    seq: H.seq,
    hs: rt.session,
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
    // Idioma das palavras da sala: o de quem criou. O juiz convidado sugere palavras nele.
    lang: getLang(),
    cat: H.settings.cat,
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
  rt.net.send('state', await seal(rt.roomKey, state));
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
  toast(t('{nome} voltou pra rodada.', { nome: old.name }));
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
    <h2 class="sheet-title">${t('{nome} quer voltar pra rodada', { nome: esc(old.name) })}</h2>
    <p>${t('Pediu pra voltar por outro celular, com a mesma carta. Se não for {nome}, toque em Não: entra como pessoa nova na próxima rodada.', { nome: esc(old.name) })}</p>
    <div class="stack">
      <button class="btn btn-primary" type="button" data-ret="yes">${t('Deixar voltar')}</button>
      <button class="link link--paper" type="button" data-ret="no">${t('Não')}</button>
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
  if (!H?.round || H.round.phase === 'choosing' || id === H.id || !rt.net) return;
  const p = H.players.find((x) => x.id === id);
  if (!p) return;
  rt.net.send('card', await seal(await sharedFor(p), cardFor(id)), { to: id });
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
  const name = cleanName(m.name) || t('Jogador');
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
    toast(t('{nome} entrou e a sala passou do limite grátis de {max} pessoas.', { nome: shown, max: money.qrMax() }));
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
  try { m = await unseal(rt.roomKey, text); } catch { return; }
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
          toast(t('{nome} caiu da rodada. Pra voltar, é só abrir o convite de novo e tocar no nome.', { nome: q.name }));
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
    const valid = (x) => x !== m.id && x !== r.judge && r.participants.includes(x);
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
  rt.net?.send('card', '', { to: id });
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
  H.settings[key] = value;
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
    toast(t('Só {n} conectados. A rodada precisa de pelo menos {min}: quem caiu pode abrir o convite de novo.', { n: activeIds(H).length, min: minPlayers(H) }));
    return render();
  }
  if (!freeCheck(H.settings, (k, v) => { H.settings[k] = v; saveHost(); schedulePublish(); })) return render();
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
        if (who.length) toast(t('Esperando {nomes} fechar o anúncio…', { nomes: joinNames(who) }));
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
    toast(t('Só {n} conectados. A rodada precisa de pelo menos {min}: quem caiu pode abrir o convite de novo.', { n: activeIds(S.host).length, min: minPlayers(S.host) }));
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
  if (similarOn(H)) {
    // Palavra parecida: sorteia um par sem repetir e o lado de cada um.
    const pool = pairsFor(H.settings.cat, H.settings.level, allowedCats(), getLang());
    H.usedPairs ??= [];
    let fresh = pool.filter((x) => !H.usedPairs.includes(pairKey(x.pair)));
    if (!fresh.length) {
      const inPool = new Set(pool.map((x) => pairKey(x.pair)));
      H.usedPairs = H.usedPairs.filter((k) => !inPool.has(k));
      fresh = pool;
    }
    const pick = fresh[randInt(fresh.length)];
    H.usedPairs.push(pairKey(pick.pair));
    const flip = randInt(2);
    [word, impWord] = [pick.pair[flip], pick.pair[1 - flip]];
    cat = pick.cat;
  } else {
    // Palavra sem repetir até acabarem as do tema e do nível.
    const pool = poolFor(H.settings.cat, H.settings.level, allowedCats(), getLang());
    let fresh = pool.filter((w) => !H.used.includes(w.word));
    if (!fresh.length) {
      const inPool = new Set(pool.map((w) => w.word));
      H.used = H.used.filter((w) => !inPool.has(w));
      fresh = pool;
    }
    const pick = fresh[randInt(fresh.length)];
    H.used.push(pick.word);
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
    hint: H.settings.hint && !impWord ? labelFor(cat, getLang()) : null,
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
  const txt = cleanWord(text);
  if (!txt) return;
  r.guesses[id] = { text: txt, ok: guessMatches(txt, r.word) };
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
  const aw = awards(stats).map((a) => ({ key: a.key, n: a.n, title: a.title, desc: a.desc, names: a.ids.map(nameOf) }));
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
  if (rt.net?.connected) {
    H.seq += 1;
    const closed = { t: 'state', seq: H.seq, hs: rt.session, closed: true, host: { id: H.id, name: H.name, pub: H.kp.pub } };
    rt.net.send('state', await seal(rt.roomKey, closed));
    for (const p of H.players) rt.net.send('card', '', { to: p.id });
    rt.net.send('host', '');
  }
  await rt.net?.end();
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
  const done = await share({ title: 'Migué', text: t('Bora ver quem dá o migué? Entra na minha sala do Migué, o jogo do impostor:'), url });
  if (done !== 'unavailable') return;
  try {
    await navigator.clipboard.writeText(url);
    toast(t('Link copiado. É só mandar pra galera.'));
  } catch {
    window.prompt(t('Copie o link da sala:'), url);
  }
}

export {
  cardFor, endRoom, finishChoosing, hostConnect, hostCreate, hostOnConnect, inviteUrl, openVoting,
  publishState, redrawJudge, removePlayer, resetScore, revealRound, ruleGuess, saveHost,
  schedulePublish, scoreFor, setSetting, shareInvite, showWord, startRound, takeGuess,
};
