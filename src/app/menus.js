// Menus de opções, placar e confirmações da sala.
import * as L from '../game/local.js';
import { esc, nameIn } from './core.js';
import { S, money } from './state.js';
import { endRoom, removePlayer, resetScore, scoreFor, shareInvite } from './host.js';
import { playerLeave } from './player.js';
import { localExit, saveLocal } from './local-game.js';
import { POINTS_HELP, awardsList, scoreSlip } from './views/room.js';
import { render } from './render.js';
import { sheet, showComplete, showLanguage, showRules } from './sheets.js';
import { t } from '../i18n/index.js';

async function showLocalMenu() {
  const busy = L.busy(S.local);
  const ret = await sheet(`
    <h2 class="sheet-title">${t('Num celular só')}</h2>
    <div class="stack">
      <button class="btn btn-paper" type="button" data-ret="score">${t('Placar e prêmios')}</button>
      <button class="btn btn-paper" type="button" data-ret="rules">${t('Como jogar')}</button>
      <button class="btn btn-paper" type="button" data-ret="lang" lang="pt-BR">Idioma · <span lang="en">Language</span></button>
      ${busy ? '' : `<button class="btn btn-paper" type="button" data-ret="setup">${t('Mudar roda e opções')}</button>`}
      <button class="btn btn-paper" type="button" data-ret="home">${t('Voltar ao início')}</button>
      <button class="btn btn-danger" type="button" data-ret="end">${t('Encerrar o jogo')}</button>
      <button class="link link--paper" type="button" data-ret="close">${t('Fechar')}</button>
    </div>`);
  if (ret === 'rules') showRules();
  else if (ret === 'lang') showLanguage();
  else if (ret === 'score') showScore();
  else if (ret === 'setup') {
    S.localView = 'setup';
    render();
  } else if (ret === 'home') localExit(false);
  else if (ret === 'end') {
    const ok = await sheet(`
      <h2 class="sheet-title">${t('Encerrar o jogo?')}</h2>
      <p>${t('A roda, a rodada e o placar são apagados deste celular.')}</p>
      <div class="stack">
        <button class="btn btn-danger" type="button" data-ret="yes">${t('Encerrar o jogo')}</button>
        <button class="link link--paper" type="button" data-ret="no">${t('Continuar jogando')}</button>
      </div>`);
    if (ok === 'yes') localExit(true);
  }
}

async function showMenu() {
  if (S.mode === 'local') return showLocalMenu();
  const isHost = S.mode === 'host';
  const title = isHost ? t('Sua sala') : t('Sala de {nome}', { nome: esc(S.view?.host?.name || '') });
  const ret = await sheet(`
    <h2 class="sheet-title">${title}</h2>
    <div class="stack">
      <button class="btn btn-paper" type="button" data-ret="score">${t('Placar e prêmios')}</button>
      <button class="btn btn-paper" type="button" data-ret="rules">${t('Como jogar')}</button>
      <button class="btn btn-paper" type="button" data-ret="lang" lang="pt-BR">Idioma · <span lang="en">Language</span></button>
      ${money.canBuy() && !money.isPremium() ? `<button class="btn btn-paper" type="button" data-ret="complete">${t('Migué Completo')}</button>` : ''}
      ${isHost
        ? `<button class="btn btn-paper" type="button" data-ret="share">${t('Mandar convite por link')}</button>
           <button class="btn btn-danger" type="button" data-ret="end">${t('Encerrar sala')}</button>`
        : `<button class="btn btn-danger" type="button" data-ret="leave">${t('Sair da sala')}</button>`}
      <button class="link link--paper" type="button" data-ret="close">${t('Fechar')}</button>
    </div>`);
  if (ret === 'rules') showRules();
  else if (ret === 'lang') showLanguage();
  else if (ret === 'score') showScore();
  else if (ret === 'complete') showComplete();
  else if (ret === 'share') shareInvite();
  else if (ret === 'end') {
    const ok = await sheet(`
      <h2 class="sheet-title">${t('Encerrar a sala?')}</h2>
      <p>${t('Todo mundo sai e o QR code para de funcionar.')}</p>
      <div class="stack">
        <button class="btn btn-danger" type="button" data-ret="yes">${t('Encerrar sala')}</button>
        <button class="link link--paper" type="button" data-ret="no">${t('Continuar jogando')}</button>
      </div>`);
    if (ok === 'yes') endRoom();
  } else if (ret === 'leave') {
    const ok = await sheet(`
      <h2 class="sheet-title">${t('Sair da sala?')}</h2>
      <p>${t('Você sai da roda. Pra voltar, é só escanear o QR code de novo.')}</p>
      <div class="stack">
        <button class="btn btn-danger" type="button" data-ret="yes">${t('Sair da sala')}</button>
        <button class="link link--paper" type="button" data-ret="no">${t('Continuar jogando')}</button>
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
    <h2 class="sheet-title">${t('Placar')}</h2>
    ${score
      ? `${scoreSlip(score, myId, { plain: true })}
         ${score.awards.length ? `<h3 class="sheet-sub">${t('Prêmios da noite')}</h3>${awardsList(score)}` : ''}`
      : `<p>${t('O placar começa quando a primeira rodada for revelada.')}</p>`}
    <h3 class="sheet-sub">${t('Como ganha ponto')}</h3>
    ${POINTS_HELP}
    <div class="stack">
      ${isHost && score ? `<button class="btn btn-danger" type="button" data-ret="reset">${t('Zerar placar')}</button>` : ''}
      <button class="btn btn-primary" type="button" data-ret="ok">${t('Fechar')}</button>
    </div>`);
  if (ret === 'reset') {
    const ok = await sheet(`
      <h2 class="sheet-title">${t('Zerar o placar?')}</h2>
      <p>${t('Os pontos e os prêmios voltam pra zero. A sala e a roda continuam.')}</p>
      <div class="stack">
        <button class="btn btn-danger" type="button" data-ret="yes">${t('Zerar placar')}</button>
        <button class="link link--paper" type="button" data-ret="no">${t('Cancelar')}</button>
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
    <h2 class="sheet-title">${t('Tirar {nome} da roda?', { nome: name })}</h2>
    <p>${t('Essa pessoa para de receber palavras. Se quiser voltar, entra de novo pelo QR code.')}</p>
    <div class="stack">
      <button class="btn btn-danger" type="button" data-ret="yes">${t('Tirar da roda')}</button>
      <button class="link link--paper" type="button" data-ret="no">${t('Cancelar')}</button>
    </div>`);
  if (ok === 'yes') removePlayer(id, true);
}

export {
  confirmKick, showMenu,
};
