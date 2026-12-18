// Cronômetro da rodada (nos dois modos).
import * as L from '../game/local.js';
import { app, buzz } from './core.js';
import { S } from './state.js';
import { publishState, saveHost } from './host.js';
import { render } from './render.js';
import { t } from '../i18n/index.js';

const TIMER_LABEL = { 0: t('Sem'), 60: '1 min', 120: '2 min', 180: '3 min', 300: '5 min' }; // o app recarrega ao trocar o idioma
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
      ? `<button class="btn btn-ghost" type="button" data-act="${startAct}">${t('Começar cronômetro ({tempo})', { tempo: TIMER_LABEL[r.timer] })}</button>`
      : `<p class="muted" data-timer-wait>${t('Esta rodada tem cronômetro de {tempo}.', { tempo: TIMER_LABEL[r.timer] })}</p>`;
  }
  const left = L.timeLeft(r);
  return `<div class="paper"><div class="slip slip--msg slip--timer"><span class="slip-small">${left ? t('Tempo') : t('O tempo acabou')}</span><span class="slip-big" data-timer aria-live="off">${clock(left)}</span></div></div>`;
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

export {
  TIMER_LABEL, startHostTimer, timerBlock,
};
