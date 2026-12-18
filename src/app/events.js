// Interação: cliques, formulários, teclado e segurar pra ver a carta.
import { levelOf, isAdultCat } from '../game/words.js';
import { normalize } from '../game/rules.js';
import * as L from '../game/local.js';
import { holdRoom } from '../services/native.js';
import { AGE_KEY, app, buzz, cleanName, cleanWord, maxImpFor, store } from './core.js';
import { S, metrics, money, rt, track } from './state.js';
import { hostCreate, hostOnConnect, openVoting, publishState, redrawJudge, revealRound, schedulePublish, setSetting, shareInvite, showWord, startRound } from './host.js';
import { castRuling, castVote, openSeats, passJudge, playerJoin, playerLeave, sendHello, submitGuess, submitWord, suggestWord } from './player.js';
import { localConfirmVote, localFor, localOpen, localPick, localSetting, localStart, localStep, saveLocal } from './local-game.js';
import { startHostTimer } from './timer.js';
import { unlockFeature } from './views/limits.js';
import { render, toast } from './render.js';
import { showComplete, showLanguage, showRules } from './sheets.js';
import { unlockQr } from './premium.js';
import { confirmKick, showMenu } from './menus.js';
import { ageDone } from './age.js';
import { t } from '../i18n/index.js';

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
      toast(t('Esse nome já está na roda.'));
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
    toast(t('Escreva seu nome pra entrar na roda.'));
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
    case 'lang': showLanguage(); break;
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
    case 'cat':
      if (isAdultCat(el.dataset.cat)) { render(); break; }
      if (el.hasAttribute('data-locked') && !(await unlockFeature('cat', el.dataset.cat))) { render(); break; }
      setSetting('cat', el.dataset.cat);
      break;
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
  rt.net?.nudge();
  if (S.mode !== 'home') keepAwake();
  // Tela acesa de novo no anfitrião: avisa a roda que voltou e manda o estado atual.
  if (S.mode === 'host' && rt.net?.connected) hostOnConnect(rt.net).catch(() => {});
  // Pagamento que estava em análise pode ter compensado (ou a compra foi feita em outro aparelho).
  money.refresh().then((on) => {
    if (!on) return;
    toast(t('Pronto! O Migué Completo está ativo neste celular.'));
    if (S.mode === 'host') schedulePublish();
    render();
  }).catch(() => {});
});
window.addEventListener('online', () => rt.net?.nudge());

export {
  keepAwake,
};
