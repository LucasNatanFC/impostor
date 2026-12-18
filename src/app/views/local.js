// Telas do modo num celular só.
import { ALL, labelFor, levelsFor, levelOf, shownCatId } from '../../game/words.js';
import { getLang } from '../../i18n/index.js';
import { outcome, verdictText } from '../../game/rules.js';
import * as L from '../../game/local.js';
import { esc, nameIn, pcClass, pcOf, pcStyle } from '../core.js';
import { S, shownCats } from '../state.js';
import { TIMER_LABEL, timerBlock } from '../timer.js';
import { menuButton } from './home.js';
import { chip, lockAttr, lockNote } from './limits.js';
import { eFace, guessesBlock, impostorSlip, scoreSlip, secretSlip, tallySlip, verdictBlock } from './room.js';
import { t } from '../../i18n/index.js';

// Quem está na roda e quem já saiu (pra rodada antiga ainda mostrar o nome certo).
function localPeople() {
  const G = S.local;
  const gone = Object.entries(G.names).filter(([id]) => !G.players.some((p) => p.id === id)).map(([id, name]) => ({ id, name }));
  return [...G.players, ...gone];
}

function localRoster(G, editable) {
  const items = G.players.map((p, i) => `<li${pcStyle(p.c)}><span class="dot" aria-hidden="true"></span><span class="nm">${i + 1}. ${esc(p.name)}</span>${editable ? `<button class="x" type="button" data-act="local-del" data-id="${esc(p.id)}" aria-label="${t('Tirar {nome} da roda', { nome: esc(p.name) })}">${t('tirar')}</button>` : ''}</li>`);
  if (!items.length) return `<p class="muted">${t('Ninguém na roda ainda.')}</p>`;
  return `<div class="paper"><ul class="slip slip--list" aria-label="${t('Pessoas na roda')}" data-local-roster>${items.join('')}</ul></div>`;
}

function viewLocalSetup() {
  const G = S.local;
  const n = G.players.length;
  const busy = L.busy(G);
  const missing = Math.max(0, L.LOCAL_MIN - n);
  const maxImp = L.maxImpFor(G);
  const s = G.settings;
  const imp = Math.min(s.impostors, maxImp);
  const level = levelOf(s.level);
  const score = L.scoreTable(G);
  const full = n >= L.LOCAL_MAX;
  const impNote = maxImp === 1 ? t('Com 6 pessoas ou mais, dá pra ter 2.') : maxImp === 2 ? t('Com 9 pessoas ou mais, dá pra ter 3.') : '';
  const r = G.round;
  let actions;
  if (busy) {
    actions = `<button class="btn btn-primary" type="button" data-act="local-game">${t('Voltar pra rodada')}</button>`;
  } else {
    const label = missing ? (missing === 1 ? t('Falta 1 pessoa') : t('Faltam {n} pessoas', { n: missing })) : r ? t('Próxima rodada') : t('Começar rodada');
    actions = `<button class="btn btn-primary" type="button" data-act="local-start" ${missing ? 'disabled' : ''}>${label}</button>
      ${r ? `<button class="btn btn-ghost" type="button" data-act="local-game">${t('Ver resultado da rodada {n}', { n: r.n })}</button>` : ''}`;
  }
  return `
  <section class="screen screen--lobby" data-local>
    <header class="top"><h1 class="title">${t('Num celular só')}</h1>${menuButton()}</header>
    <p class="muted">${t('O celular passa de mão em mão. Escreva os nomes na ordem em que vocês estão sentados.')}</p>
    <section>
      <h2 class="section-title">${t('Na roda')} <span class="count">${n}</span></h2>
      ${localRoster(G, !busy)}
      ${busy ? `<p class="row-sub note">${t('A rodada está no meio. A roda muda quando ela acabar.')}</p>`
        : full ? `<p class="row-sub note">${t('A roda já tem {n} pessoas, o máximo.', { n: L.LOCAL_MAX })}</p>`
          : `<form class="stack add-row" data-form="local-add" novalidate>
          <label class="field">
            <span class="field-label">${t('Nome')}</span>
            <input id="local-nome" name="nome" maxlength="20" required autocomplete="off" autocapitalize="words" enterkeyhint="done" placeholder="${t('Quem mais está na roda?')}">
          </label>
          <button class="btn btn-ghost" type="submit">${t('Pôr na roda')}</button>
        </form>`}
    </section>
    ${score ? `<section>
      <h2 class="section-title">${t('Placar')} <span class="count">${score.rounds} ${score.rounds === 1 ? t('rodada') : t('rodadas')}</span></h2>
      ${scoreSlip(score, null)}
    </section>` : ''}
    <section class="settings" aria-label="${t('Ajustes da rodada')}">
      <div>
        <h2 class="section-title">${t('Tema das palavras')}</h2>
        <div class="chips" role="group" aria-label="${t('Tema das palavras')}">
          ${[ALL, ...shownCats()].map((c) => chip('cat', c.id, labelFor(c.id, getLang()), shownCatId(s.cat) === c.id, 'data-act="cat" data-cat')).join('')}
        </div>
      </div>
      <div>
        <h2 class="section-title">${t('Dificuldade')}</h2>
        <div class="chips" role="group" aria-label="${t('Dificuldade das palavras')}">
          ${levelsFor(getLang()).map((l) => chip('level', l.id, l.label, level === l.id, 'data-act="level" data-level', 'chip--level')).join('')}
        </div>
        <p class="row-sub level-note">${levelsFor(getLang()).find((l) => l.id === level).note}</p>
      </div>
      <div class="row">
        <div><span class="row-title">${t('Impostores')}</span>${impNote ? `<span class="row-sub">${impNote}</span>` : ''}</div>
        <div class="stepper">
          <button type="button" data-act="imp" data-d="-1" aria-label="${t('Menos impostores')}" ${imp <= 1 ? 'disabled' : ''}>−</button>
          <output aria-live="polite">${imp}</output>
          <button type="button" data-act="imp" data-d="1" aria-label="${t('Mais impostores')}" ${imp >= maxImp ? 'disabled' : ''}>+</button>
        </div>
      </div>
      <label class="row">
        <span><span class="row-title">${t('Impostor com palavra parecida')}${lockNote('mode', 'similar')}</span><span class="row-sub">${t('Recebe uma palavra parecida (ônibus em vez de carro) e não sabe que é o impostor.')}</span></span>
        <input class="switch" type="checkbox" data-act="similar" ${lockAttr('mode', 'similar')} ${s.similar ? 'checked' : ''}>
      </label>
      ${s.similar ? '' : `<label class="row">
        <span><span class="row-title">${t('Dica pro impostor')}</span><span class="row-sub">${t('Ele fica sabendo o tema da palavra.')}</span></span>
        <input class="switch" type="checkbox" data-act="hint" ${s.hint ? 'checked' : ''}>
      </label>`}
      <div>
        <h2 class="section-title">${t('Votação')}</h2>
        <div class="chips" role="group" aria-label="${t('Como votar')}">
          <button class="chip" type="button" data-act="local-vote-mode" data-mode="phone" aria-pressed="${s.vote === 'phone'}">${t('No celular, escondido')}</button>
          <button class="chip" type="button" data-act="local-vote-mode" data-mode="point" aria-pressed="${s.vote === 'point'}">${t('Apontar o dedo')}</button>
        </div>
        <p class="row-sub level-note">${s.vote === 'point'
          ? t('Todo mundo aponta junto pra quem acha que é o impostor, e alguém marca no celular.')
          : t('O celular passa de novo e cada um vota sem ninguém ver.')}</p>
      </div>
      <div>
        <h2 class="section-title">${t('Cronômetro')}</h2>
        <div class="chips" role="group" aria-label="${t('Tempo da rodada')}">
          ${L.TIMERS.map((sec) => `<button class="chip" type="button" data-act="local-timer" data-t="${sec}" aria-pressed="${s.timer === sec}">${TIMER_LABEL[sec]}</button>`).join('')}
        </div>
      </div>
    </section>
    <div class="actions actions--sticky">${actions}</div>
  </section>`;
}

// "Passe o celular para Fulano": não mostra nada de ninguém até a pessoa confirmar.
function localPass(r, who, what, done) {
  const name = esc(S.local.names[who] ?? t('alguém'));
  return `
  <section class="screen screen--msg" data-pass="${esc(who)}">
    <header class="top"><h1 class="title">${t('Rodada {n}', { n: r.n })}</h1>${menuButton()}</header>
    <div class="paper tilt-l"><div class="slip slip--msg">
      <span class="slip-small">${t('Passe o celular para')}</span>
      <span class="slip-big" data-fit data-pass-name>${name}</span>
      <span class="slip-small">${what}</span>
    </div></div>
    <p class="muted" data-progress>${done}</p>
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-ready">${t('Sou {nome}', { nome: name })}</button>
    </div>
  </section>`;
}

function viewLocalCard(r, who) {
  const name = S.local.names[who];
  const last = r.at === r.participants.length - 1;
  return `
  <section class="screen screen--round" data-round="${r.n}" data-card-of="${esc(who)}">
    <header class="top"><h1 class="title">${t('{nome}, sua carta', { nome: esc(name) })}</h1></header>
    ${secretSlip(L.cardFor(r, who), r.n, localPeople())}
    <p class="muted">${t('Segure o papel pra ver e solte pra esconder. Depois, passe o celular.')}</p>
    ${r.similar ? `<p class="muted">${t('Alguém recebeu uma palavra parecida e não sabe que é o impostor. Pode ser você.')}</p>` : ''}
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-seen">${last ? t('Já vi. Começar a rodada') : t('Já vi. Passar adiante')}</button>
    </div>
  </section>`;
}

function viewLocalPlaying(r) {
  const G = S.local;
  const nImp = r.impostors.length;
  return `
  <section class="screen screen--round" data-round="${r.n}">
    <header class="top"><h1 class="title">${t('Rodada {n}', { n: r.n })}</h1>${menuButton()}</header>
    <div class="stack-tight">
      <p class="first" data-first>${t('Quem começa: {nome}.', { nome: esc(G.names[r.first]) })}</p>
      <p class="muted">${t('Cada um fala uma palavra ligada à sua, seguindo a roda. Depois de uma ou duas voltas, votem.')}</p>
      ${nImp > 1 ? `<p class="muted">${t('Nesta rodada são {n} impostores.', { n: nImp })}</p>` : ''}
      ${r.similar ? `<p class="muted">${t('Alguém recebeu uma palavra parecida e não sabe que é o impostor.')}</p>` : ''}
    </div>
    ${timerBlock(r, 'local-timer-go')}
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-vote">${r.vote === 'point' ? t('Hora de apontar') : t('Votar')}</button>
      <button class="link" type="button" data-act="local-skip">${t('Revelar sem votar')}</button>
    </div>
  </section>`;
}

function localBallot(r, voter, q, hint) {
  const players = localPeople();
  const limit = L.voteLimit(r);
  const multi = limit > 1;
  const pick = S.localPick;
  const full = multi && pick.length >= limit;
  const options = r.participants.filter((id) => id !== voter);
  return `<div class="paper paper--peek">${eFace('desconfiado', 'e-peek')}<div class="slip slip--vote">
      <p class="vote-q" id="vote-q">${q}</p>
      <ul class="vote-list" role="${multi ? 'group' : 'radiogroup'}" aria-labelledby="vote-q">
        ${options.map((id) => {
          const on = pick.includes(id);
          const off = full && !on;
          return `<li><button type="button" class="vote-opt${pcClass(players, id)}"${pcOf(players, id)} role="${multi ? 'checkbox' : 'radio'}" aria-checked="${on}"${off ? ' aria-disabled="true"' : ''} data-act="local-pick" data-id="${esc(id)}"><span class="nm">${esc(nameIn(players, id))}</span></button></li>`;
        }).join('')}
      </ul>
    </div></div>
    <p class="muted">${hint}</p>`;
}

function viewLocalVote(r, who) {
  const name = esc(S.local.names[who]);
  const limit = L.voteLimit(r);
  const q = t(limit > 1 ? '{nome}, quem são os impostores?' : '{nome}, quem é o impostor?', { nome: name });
  return `
  <section class="screen screen--vote" data-round="${r.n}" data-voter="${esc(who)}">
    <header class="top"><h1 class="title">${t('Votação da rodada {n}', { n: r.n })}</h1></header>
    ${localBallot(r, who, q, limit > 1 ? t('Circule até {n} nomes. Ninguém mais vê o seu voto.', { n: limit }) : t('Ninguém mais vê o seu voto.'))}
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-confirm" ${S.localPick.length ? '' : 'disabled'}>${t('Confirmar voto')}</button>
    </div>
  </section>`;
}

function viewLocalPoint(r) {
  const limit = L.voteLimit(r);
  const q = limit > 1 ? t('Em quem a roda apontou? (até {n})', { n: limit }) : t('Em quem a roda apontou?');
  return `
  <section class="screen screen--vote" data-round="${r.n}" data-pointing>
    <header class="top"><h1 class="title">${t('Rodada {n}: apontem!', { n: r.n })}</h1>${menuButton()}</header>
    <p class="lead">${t(limit > 1 ? 'Contem até três e apontem todos juntos pra quem acham que é impostor.' : 'Contem até três e apontem todos juntos pra quem acham que é o impostor.')}</p>
    ${localBallot(r, null, q, t('Marque quem levou mais dedos. Se ficou dividido, é empate.'))}
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-confirm">${S.localPick.length ? t('Confirmar') : t('Deu empate')}</button>
      <button class="link" type="button" data-act="local-skip">${t('Revelar sem votar')}</button>
    </div>
  </section>`;
}

function localVerdict(r, phase) {
  const players = localPeople();
  const nameOf = (id) => nameIn(players, id);
  if (phase === 'guess') {
    const view = { ...r, guesses: {}, guessed: Object.keys(r.guesses || {}) };
    return verdictBlock(verdictText(view, outcome(view), null, nameOf, 'guess'), 'guess');
  }
  const o = outcome(r);
  return verdictBlock(verdictText(r, o, null, nameOf, 'reveal'), o.stolen ? 'stolen' : o.verdict || 'none');
}

function viewLocalGuessPass(r, who) {
  const name = esc(S.local.names[who]);
  return `
  <section class="screen screen--guess" data-round="${r.n}">
    <header class="top"><h1 class="title">${t('Rodada {n}', { n: r.n })}</h1>${menuButton()}</header>
    ${localVerdict(r, 'guess')}
    ${impostorSlip(r, localPeople(), null)}
    <p class="lead">${t('Passe o celular para {nome} chutar a palavra.', { nome: name })}</p>
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-ready">${t('Sou {nome}', { nome: name })}</button>
      <button class="btn btn-ghost" type="button" data-act="local-show-word">${t('Mostrar a palavra agora')}</button>
    </div>
  </section>`;
}

function viewLocalGuess(r, who) {
  return `
  <section class="screen screen--guess" data-round="${r.n}" data-guesser="${esc(who)}">
    <header class="top"><h1 class="title">${t('{nome}, seu palpite', { nome: esc(S.local.names[who]) })}</h1></header>
    <form class="stack" data-form="local-guess" novalidate>
      <label class="field">
        <span class="field-label">${r.similar ? t('Qual era a palavra da roda?') : t('Qual era a palavra?')}</span>
        <input id="palpite" name="palpite" maxlength="30" required autocomplete="off" autocapitalize="sentences"
          spellcheck="false" enterkeyhint="send" placeholder="${t('Seu palpite')}">
      </label>
      <p class="muted">${r.similar ? t('A sua palavra era parecida, mas não era a mesma. ') : ''}${t('Você tem uma chance.')}</p>
      <button class="btn btn-primary" type="submit">${t('Chutar')}</button>
    </form>
  </section>`;
}

function viewLocalReveal(r) {
  const G = S.local;
  const players = localPeople();
  const o = outcome(r);
  const multi = r.impostors.length > 1;
  const score = L.scoreTable(G);
  return `
  <section class="screen screen--reveal" data-round="${r.n}">
    <header class="top"><h1 class="title">${t('Rodada {n}', { n: r.n })}</h1>${menuButton()}</header>
    ${localVerdict(r, 'reveal')}
    ${impostorSlip(r, players, null)}
    <div class="paper tilt-l drop drop--late"><div class="slip">
      <span class="face-label">${r.similar ? t('A palavra da roda era') : t('A palavra era')}</span>
      <span class="word" data-word data-fit>${esc(r.word)}</span>
      ${r.similar && r.impWord ? `<span class="slip-small imp-word">${multi ? t('os impostores tinham') : t('o impostor tinha')} <span data-imp-word>${esc(r.impWord)}</span></span>` : ''}
    </div></div>
    ${guessesBlock(r, o, players, null, true)}
    ${o.rows.length && !r.pointed ? tallySlip(r, o, players, null) : ''}
    ${score ? `<section>
      <h2 class="section-title">${t('Placar')}</h2>
      ${scoreSlip(score, null, { delta: true })}
    </section>` : ''}
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-start" ${L.canStart(G) ? '' : 'disabled'}>${t('Próxima rodada')}</button>
      <button class="btn btn-ghost" type="button" data-act="local-setup">${t('Mudar roda e opções')}</button>
    </div>
  </section>`;
}

export {
  localPass, viewLocalCard, viewLocalGuess, viewLocalGuessPass, viewLocalPlaying, viewLocalPoint,
  viewLocalReveal, viewLocalSetup, viewLocalVote,
};
