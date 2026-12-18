// Menus de opções, placar e confirmações da sala.
import * as L from '../game/local.js';
import { esc, nameIn } from './core.js';
import { S, money } from './state.js';
import { endRoom, removePlayer, resetScore, scoreFor, shareInvite } from './host.js';
import { playerLeave } from './player.js';
import { localExit, saveLocal } from './local-game.js';
import { POINTS_HELP, awardsList, scoreSlip } from './views/room.js';
import { render } from './render.js';
import { sheet, showComplete, showRules } from './sheets.js';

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

export {
  confirmKick, showMenu,
};
