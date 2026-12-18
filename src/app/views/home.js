// Telas de entrada: início, site, idade, convite e peças comuns.
import { joinNames } from '../../game/rules.js';
import qrcode from '../../vendor/qrcode.js';
import { PLAY_URL } from '../../services/config.js';
import { NAME_KEY, esc, pcStyle, store } from '../core.js';
import { S, money, track } from '../state.js';
import { openSeats } from '../player.js';
import { LANG_BUTTON, privacyPage } from '../sheets.js';
import { t } from '../../i18n/index.js';

const MENU_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2.2" fill="currentColor"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><circle cx="19" cy="12" r="2.2" fill="currentColor"/></svg>`;
const menuButton = () => `<button class="icon-btn" type="button" data-act="menu" aria-label="${t('Opções')}">${MENU_ICON}</button>`;

function nameField() {
  const saved = esc(store.get(NAME_KEY) || '');
  return `
    <label class="field">
      <span class="field-label">${t('Seu nome')}</span>
      <input id="nome" name="nome" maxlength="20" required value="${saved}"
        placeholder="${t('Como te chamam na roda')}" autocomplete="nickname" autocapitalize="words" enterkeyhint="go">
    </label>`;
}

function viewHome() {
  return `
  <section class="screen screen--home">
    <div class="hero">
      <div class="brand">
        <img class="brand-e" src="icons/e-nervoso.png" alt="" width="508" height="776" decoding="async">
        <h1 class="logo">${t('Migué')}</h1>
        <p class="logo-sub">${t('o jogo do impostor')}</p>
      </div>
      <div class="deck" aria-hidden="true">
        <span class="deal" style="--i: 0">${t('Pizza')}</span>
        <span class="deal" style="--i: 1">${t('Pizza')}</span>
        <span class="deal deal--odd" style="--i: 3">?</span>
        <span class="deal" style="--i: 2">${t('Pizza')}</span>
      </div>
      <p class="tagline">${t('Todo mundo recebe a mesma palavra. Menos&nbsp;um.')}</p>
    </div>
    <div class="modes">
      <section class="mode mode--qr" aria-labelledby="mode-qr">
        <h2 class="mode-title" id="mode-qr">${t('Cada um no seu celular')}</h2>
        <p class="mode-sub">${t('Você mostra o QR code e cada um vê a carta e vota no próprio celular. Precisa de internet.')}</p>
        <form class="stack" data-form="create" novalidate>
          ${nameField()}
          <button class="btn btn-primary" type="submit">${t('Criar sala')}</button>
        </form>
      </section>
      <section class="mode" aria-labelledby="mode-local">
        <h2 class="mode-title" id="mode-local">${t('Num celular só')}</h2>
        <p class="mode-sub">${t('Sem internet. O celular passa de mão em mão pra cada um ver a carta.')}</p>
        <button class="btn btn-ghost" type="button" data-act="local">${t('Jogar num celular só')}</button>
      </section>
    </div>
    <div class="home-links">
      <button class="link" type="button" data-act="rules">${t('Como jogar')}</button>
      ${LANG_BUTTON}
      ${money.canBuy() && !money.isPremium() ? `<button class="link" type="button" data-act="complete">${t('Migué Completo')}</button>` : ''}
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
    ? t('Baixe o app pra criar a sua sala e chamar a galera, ou pra jogar num celular só.')
    : android
      ? t('Ele chega na Play Store em breve. Criar a sua sala e jogar num celular só é pelo app.')
      : t('Por enquanto ele é só pra Android. Criar a sua sala e jogar num celular só é pelo app.');
  return `
  <section class="screen screen--home screen--site">
    <div class="hero">
      <div class="brand">
        <img class="brand-e" src="icons/e-nervoso.png" alt="" width="508" height="776" decoding="async">
        <h1 class="logo">${t('Migué')}</h1>
        <p class="logo-sub">${t('o jogo do impostor')}</p>
      </div>
      <p class="tagline">${t('Todo mundo recebe a mesma palavra. Menos&nbsp;um.')}</p>
    </div>
    <div class="modes">
      <section class="mode mode--qr" aria-labelledby="site-app">
        <h2 class="mode-title" id="site-app">${t('O Migué é um app')}</h2>
        <p class="mode-sub">${how}</p>
        ${play ? `<a class="btn btn-primary" href="${esc(PLAY_URL)}" target="_blank" rel="noopener" data-invite="site">${t('Baixar o Migué')}</a>` : ''}
      </section>
      <section class="mode" aria-labelledby="site-join">
        <h2 class="mode-title" id="site-join">${t('Te chamaram pra uma sala?')}</h2>
        <p class="mode-sub">${t('Escaneie o QR code no celular de quem criou a sala, ou abra o link que te mandaram. Você entra pelo navegador, sem baixar nada.')}</p>
      </section>
    </div>
    <div class="home-links">
      <button class="link" type="button" data-act="rules">${t('Como jogar')}</button>
      ${LANG_BUTTON}
      <a class="link" href="${privacyPage()}" target="_blank" rel="noopener">${t('Política de privacidade')}</a>
    </div>
  </section>`;
}

// Primeira abertura do app: faixa de idade, sem nome e sem data de nascimento.
function viewAge() {
  return `
  <section class="screen screen--msg screen--age">
    <div class="paper tilt-l"><div class="slip slip--msg">
      <h1 class="slip-big" tabindex="-1" data-focus>${t('Qual a sua idade?')}</h1>
      <span class="slip-small">${t('Serve pra ajustar anúncios e estatísticas à sua idade. Fica só neste celular.')}</span>
    </div></div>
    <div class="actions">
      <button class="btn btn-ghost" type="button" data-act="age" data-age="menos13">${t('Menos de 13 anos')}</button>
      <button class="btn btn-ghost" type="button" data-act="age" data-age="13a17">${t('De 13 a 17 anos')}</button>
      <button class="btn btn-ghost" type="button" data-act="age" data-age="18mais">${t('18 anos ou mais')}</button>
    </div>
  </section>`;
}

function viewJoin() {
  const v = S.view;
  const names = (v?.players || []).map((p) => p.name);
  const seats = openSeats(v);
  const slip = v?.host?.name
    ? `<span class="slip-big" data-fit>${esc(v.host.name)}</span><span class="slip-small">${t('chamou você pra roda')}</span>`
    : `<span class="slip-small">${t('Procurando a sala…')}</span>`;
  return `
  <section class="screen screen--home">
    <div class="hero">
      <div class="paper tilt-r"><div class="slip slip--invite">${slip}</div></div>
      ${names.length ? `<p class="muted">${t('Na roda: {nomes}', { nomes: esc(joinNames(names)) })}</p>` : ''}
    </div>
    ${seats.length ? `<section class="seats">
      <h2 class="section-title">${t('Caiu da rodada?')}</h2>
      <p class="row-sub">${t('Toque no seu nome pra voltar com a mesma carta.')}</p>
      <div class="chips" role="group" aria-label="${t('Voltar pra rodada')}" data-seats>
        ${seats.map((p) => `<button class="chip${Number.isInteger(p.c) ? ' has-pc' : ''}" type="button" data-act="seat" data-id="${esc(p.id)}"${pcStyle(p.c)}>${esc(p.name)}</button>`).join('')}
      </div>
    </section>` : ''}
    <div class="stack">
      <form class="stack" data-form="join" novalidate>
        ${nameField()}
        <button class="btn btn-primary" type="submit">${t('Entrar na sala')}</button>
      </form>
      <button class="link" type="button" data-act="rules">${t('Como jogar')}</button>
      ${LANG_BUTTON}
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
  return `<svg viewBox="${-q} ${-q} ${n + 2 * q} ${n + 2 * q}" shape-rendering="crispEdges" role="img" aria-label="${t('QR code para entrar na sala')}"><rect x="${-q}" y="${-q}" width="${n + 2 * q}" height="${n + 2 * q}" fill="#fff"/><path d="${d}" fill="#141d5e"/></svg>`;
}

function rosterSlip(players, myId, canKick) {
  const items = players.map((p) => {
    const me = p.id === myId;
    const tags = me
      ? `<span class="tag">${t('você')}</span>`
      : `${p.on ? '' : `<span class="tag">${t('sem conexão')}</span>`}${canKick ? `<button class="x" type="button" data-act="kick" data-id="${esc(p.id)}" aria-label="${t('Tirar {nome} da roda', { nome: esc(p.name) })}">${t('tirar')}</button>` : ''}`;
    return `<li class="${p.on || me ? '' : 'is-off'}"${pcStyle(p.c)}><span class="dot" aria-hidden="true"></span><span class="nm">${esc(p.name)}</span>${tags}</li>`;
  });
  return `<div class="paper"><ul class="slip slip--list" aria-label="${t('Pessoas na roda')}">${items.join('')}</ul></div>`;
}

export {
  menuButton, qrSvg, rosterSlip, viewAge, viewHome, viewJoin, viewSite,
};
