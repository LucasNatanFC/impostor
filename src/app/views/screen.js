// Escolhe a tela da vez para cada modo.
import * as L from '../../game/local.js';
import { guestOnlySite } from '../../services/native.js';
import { NAME_KEY, esc, store } from '../core.js';
import { S } from '../state.js';
import { appInvite } from '../player.js';
import { viewAge, viewHome, viewJoin, viewSite } from './home.js';
import { viewChoosing, viewGuess, viewLobby, viewMessage, viewReveal, viewRound, viewVote, viewWait } from './room.js';
import { localPass, viewLocalCard, viewLocalGuess, viewLocalGuessPass, viewLocalPlaying, viewLocalPoint, viewLocalReveal, viewLocalSetup, viewLocalVote } from './local.js';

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

export {
  currentView,
};
