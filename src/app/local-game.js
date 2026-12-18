// Num celular só: ações da partida sem internet.
import * as L from '../game/local.js';
import { guestOnlySite } from '../services/native.js';
import { NAME_KEY, buzz, cleanName, store } from './core.js';
import { S, allowedCats, money, roundProps, track, trackEnd } from './state.js';
import { freeCheck } from './views/limits.js';
import { render } from './render.js';
import { nudgeOffer } from './premium.js';
import { keepAwake } from './events.js';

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
    G = L.newGame();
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
  L.startRound(G, undefined, allowedCats());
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

export {
  LOCAL_KEY, localConfirmVote, localExit, localFor, localOpen, localPick, localSetting, localStart,
  localStep, saveLocal,
};
