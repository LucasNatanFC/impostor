// Desenha a tela, o aviso de conexão, o toast e ajusta textos e banner.
import * as L from '../game/local.js';
import { HOST_AWAY_GRACE, HOST_AWAY_LONG, app, bannerEl, dlg, toastEl } from './core.js';
import { S, money } from './state.js';
import { currentView } from './views/screen.js';
import { t } from '../i18n/index.js';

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
    msg = S.conn === 'connecting' ? t('Conectando…') : t('Sem conexão. Tentando de novo…');
    alert = S.conn !== 'connecting';
  } else if (S.mode === 'player' && S.me?.joined && S.view && !S.view.closed && S.hostOnline === false) {
    const away = Date.now() - (S.hostAwaySince || 0);
    const host = S.view.host.name;
    if (away >= HOST_AWAY_LONG) {
      msg = t('O celular de {nome} está sem conexão há um tempo. Peça pra abrir o Migué de novo: a rodada continua de onde parou.', { nome: host });
      alert = true;
    } else if (away >= HOST_AWAY_GRACE) {
      const phase = S.view.round?.phase;
      msg = phase === 'playing' || phase === 'voting' || phase === 'guess'
        ? t('O celular de {nome} está sem conexão (tela apagada ou internet fraca). Podem seguir com as dicas: votos e palpites chegam quando o celular voltar.', { nome: host })
        : t('O celular de {nome} está sem conexão (tela apagada ou internet fraca). O jogo segue quando o celular voltar.', { nome: host });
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

export {
  render, renderBanner, syncAdBanner, toast,
};
