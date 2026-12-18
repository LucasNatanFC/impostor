// Escolhe a tela da vez para cada modo.
import * as L from '../../game/local.js';
import { guestOnlySite } from '../../services/native.js';
import { NAME_KEY, esc, store } from '../core.js';
import { S } from '../state.js';
import { appInvite } from '../player.js';
import { viewAge, viewHome, viewJoin, viewSite } from './home.js';
import { viewChoosing, viewGuess, viewLobby, viewMessage, viewReveal, viewRound, viewVote, viewWait } from './room.js';
import { localPass, viewLocalCard, viewLocalGuess, viewLocalGuessPass, viewLocalPlaying, viewLocalPoint, viewLocalReveal, viewLocalSetup, viewLocalVote } from './local.js';
import { t } from '../../i18n/index.js';

function localScreen() {
  const G = S.local;
  const r = G.round;
  if (!r || S.localView === 'setup') return ['l-setup', viewLocalSetup()];
  const who = L.holder(r);
  if (r.phase === 'pass') {
    if (!S.localReady) return [`l-pass-${r.n}-${r.at}`, localPass(r, who, t('pra ver a carta. Só {nome} pode olhar.', { nome: esc(G.names[who] ?? t('essa pessoa')) }), t('{n} de {total} já viram a carta.', { n: r.at, total: r.participants.length }))];
    return [`l-card-${r.n}-${r.at}`, viewLocalCard(r, who)];
  }
  if (r.phase === 'playing') return [`l-play-${r.n}`, viewLocalPlaying(r)];
  if (r.phase === 'voting') {
    if (!S.localReady) return [`l-vpass-${r.n}-${r.at}`, localPass(r, who, t('pra votar escondido.'), t('{n} de {total} já votaram.', { n: r.at, total: r.participants.length }))];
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
  if (!S.me) return ['loading', viewMessage(t('Abrindo o convite…'), '')];
  if (!v && S.searchSlow && !typingName()) {
    return S.conn === 'online'
      ? ['notfound', viewMessage(t('Não achei essa sala'), t('Ela pode ter sido encerrada, ou o celular de quem criou está sem internet ou com o jogo fechado. Peça pra mostrar o QR code de novo.'), { act: 'retry', label: t('Tentar de novo') }, { act: 'leave', label: t('Ir pro início') })]
      : ['notfound-off', viewMessage(t('Sem conexão'), t('Não consegui chegar na sala. Confira a internet do seu celular e tente de novo.'), { act: 'retry', label: t('Tentar de novo') }, { act: 'leave', label: t('Ir pro início') })];
  }
  if (!S.me.joined) return ['join', viewJoin()];
  if (!v) return ['loading', viewMessage(t('Entrando na sala…'), t('Conectando com o celular de quem criou a sala.'))];
  if (v.closed) {
    return ['closed', viewMessage(t('A sala foi encerrada'), t('{nome} encerrou o jogo.', { nome: esc(v.host?.name || t('Quem criou a sala')) }), { act: 'leave', label: t('Voltar ao início') }, null, appInvite('closed'))];
  }
  if (v.kicked?.includes(S.me.id)) {
    return ['kicked', viewMessage(t('Você saiu da roda'), t('{nome} tirou você da sala.', { nome: esc(v.host.name) }), { act: 'rejoin', label: t('Entrar de novo') }, { act: 'leave', label: t('Voltar ao início') })];
  }
  if (v.moved?.includes(S.me.id)) {
    return ['moved', viewMessage(t('Você voltou por outro celular'), t('Seu lugar na roda passou pro outro celular. Se quiser jogar por este também, entre como pessoa nova.'), { act: 'rejoin', label: t('Entrar como pessoa nova') }, { act: 'leave', label: t('Voltar ao início') })];
  }
  if (S.me.seat && !v.players?.some((p) => p.id === S.me.id)) {
    const host = esc(v.host?.name || t('Quem criou a sala'));
    return ['seat-wait', viewMessage(t('Esperando {nome} confirmar', { nome: host }), t('{nome} confirma no celular que é você voltando pra rodada.', { nome: host }))];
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
    return ['invalid', viewMessage(t('Esse convite não abre'), t('Peça pra quem criou a sala mostrar o QR code de novo.'), { act: 'leave', label: t('Ir pro início') })];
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
