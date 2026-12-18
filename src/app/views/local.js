// Telas do modo num celular só.
import { ALL, LEVELS, levelOf, shownCatId } from '../../game/words.js';
import { outcome, verdictText } from '../../game/rules.js';
import * as L from '../../game/local.js';
import { esc, nameIn, pcClass, pcOf, pcStyle } from '../core.js';
import { S, shownCats } from '../state.js';
import { TIMER_LABEL, timerBlock } from '../timer.js';
import { menuButton } from './home.js';
import { chip, lockAttr, lockNote } from './limits.js';
import { eFace, guessesBlock, impostorSlip, scoreSlip, secretSlip, tallySlip, verdictBlock } from './room.js';

// Quem está na roda e quem já saiu (pra rodada antiga ainda mostrar o nome certo).
function localPeople() {
  const G = S.local;
  const gone = Object.entries(G.names).filter(([id]) => !G.players.some((p) => p.id === id)).map(([id, name]) => ({ id, name }));
  return [...G.players, ...gone];
}

function localRoster(G, editable) {
  const items = G.players.map((p, i) => `<li${pcStyle(p.c)}><span class="dot" aria-hidden="true"></span><span class="nm">${i + 1}. ${esc(p.name)}</span>${editable ? `<button class="x" type="button" data-act="local-del" data-id="${esc(p.id)}" aria-label="Tirar ${esc(p.name)} da roda">tirar</button>` : ''}</li>`);
  if (!items.length) return '<p class="muted">Ninguém na roda ainda.</p>';
  return `<div class="paper"><ul class="slip slip--list" aria-label="Pessoas na roda" data-local-roster>${items.join('')}</ul></div>`;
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
  const impNote = maxImp === 1 ? 'Com 6 pessoas ou mais, dá pra ter 2.' : maxImp === 2 ? 'Com 9 pessoas ou mais, dá pra ter 3.' : '';
  const r = G.round;
  let actions;
  if (busy) {
    actions = '<button class="btn btn-primary" type="button" data-act="local-game">Voltar pra rodada</button>';
  } else {
    const label = missing ? (missing === 1 ? 'Falta 1 pessoa' : `Faltam ${missing} pessoas`) : r ? 'Próxima rodada' : 'Começar rodada';
    actions = `<button class="btn btn-primary" type="button" data-act="local-start" ${missing ? 'disabled' : ''}>${label}</button>
      ${r ? `<button class="btn btn-ghost" type="button" data-act="local-game">Ver resultado da rodada ${r.n}</button>` : ''}`;
  }
  return `
  <section class="screen screen--lobby" data-local>
    <header class="top"><h1 class="title">Num celular só</h1>${menuButton()}</header>
    <p class="muted">O celular passa de mão em mão. Escreva os nomes na ordem em que vocês estão sentados.</p>
    <section>
      <h2 class="section-title">Na roda <span class="count">${n}</span></h2>
      ${localRoster(G, !busy)}
      ${busy ? '<p class="row-sub note">A rodada está no meio. A roda muda quando ela acabar.</p>'
        : full ? `<p class="row-sub note">A roda já tem ${L.LOCAL_MAX} pessoas, o máximo.</p>`
          : `<form class="stack add-row" data-form="local-add" novalidate>
          <label class="field">
            <span class="field-label">Nome</span>
            <input id="local-nome" name="nome" maxlength="20" required autocomplete="off" autocapitalize="words" enterkeyhint="done" placeholder="Quem mais está na roda?">
          </label>
          <button class="btn btn-ghost" type="submit">Pôr na roda</button>
        </form>`}
    </section>
    ${score ? `<section>
      <h2 class="section-title">Placar <span class="count">${score.rounds} ${score.rounds === 1 ? 'rodada' : 'rodadas'}</span></h2>
      ${scoreSlip(score, null)}
    </section>` : ''}
    <section class="settings" aria-label="Ajustes da rodada">
      <div>
        <h2 class="section-title">Tema das palavras</h2>
        <div class="chips" role="group" aria-label="Tema das palavras">
          ${[ALL, ...shownCats()].map((c) => chip('cat', c.id, c.label, shownCatId(s.cat) === c.id, 'data-act="cat" data-cat')).join('')}
        </div>
      </div>
      <div>
        <h2 class="section-title">Dificuldade</h2>
        <div class="chips" role="group" aria-label="Dificuldade das palavras">
          ${LEVELS.map((l) => chip('level', l.id, l.label, level === l.id, 'data-act="level" data-level', 'chip--level')).join('')}
        </div>
        <p class="row-sub level-note">${LEVELS.find((l) => l.id === level).note}</p>
      </div>
      <div class="row">
        <div><span class="row-title">Impostores</span>${impNote ? `<span class="row-sub">${impNote}</span>` : ''}</div>
        <div class="stepper">
          <button type="button" data-act="imp" data-d="-1" aria-label="Menos impostores" ${imp <= 1 ? 'disabled' : ''}>−</button>
          <output aria-live="polite">${imp}</output>
          <button type="button" data-act="imp" data-d="1" aria-label="Mais impostores" ${imp >= maxImp ? 'disabled' : ''}>+</button>
        </div>
      </div>
      <label class="row">
        <span><span class="row-title">Impostor com palavra parecida${lockNote('mode', 'similar')}</span><span class="row-sub">Recebe uma palavra parecida (ônibus em vez de carro) e não sabe que é o impostor.</span></span>
        <input class="switch" type="checkbox" data-act="similar" ${lockAttr('mode', 'similar')} ${s.similar ? 'checked' : ''}>
      </label>
      ${s.similar ? '' : `<label class="row">
        <span><span class="row-title">Dica pro impostor</span><span class="row-sub">Ele fica sabendo o tema da palavra.</span></span>
        <input class="switch" type="checkbox" data-act="hint" ${s.hint ? 'checked' : ''}>
      </label>`}
      <div>
        <h2 class="section-title">Votação</h2>
        <div class="chips" role="group" aria-label="Como votar">
          <button class="chip" type="button" data-act="local-vote-mode" data-mode="phone" aria-pressed="${s.vote === 'phone'}">No celular, escondido</button>
          <button class="chip" type="button" data-act="local-vote-mode" data-mode="point" aria-pressed="${s.vote === 'point'}">Apontar o dedo</button>
        </div>
        <p class="row-sub level-note">${s.vote === 'point'
          ? 'Todo mundo aponta junto pra quem acha que é o impostor, e alguém marca no celular.'
          : 'O celular passa de novo e cada um vota sem ninguém ver.'}</p>
      </div>
      <div>
        <h2 class="section-title">Cronômetro</h2>
        <div class="chips" role="group" aria-label="Tempo da rodada">
          ${L.TIMERS.map((t) => `<button class="chip" type="button" data-act="local-timer" data-t="${t}" aria-pressed="${s.timer === t}">${TIMER_LABEL[t]}</button>`).join('')}
        </div>
      </div>
    </section>
    <div class="actions actions--sticky">${actions}</div>
  </section>`;
}

// "Passe o celular para Fulano": não mostra nada de ninguém até a pessoa confirmar.
function localPass(r, who, what, done) {
  const name = esc(S.local.names[who] ?? 'alguém');
  return `
  <section class="screen screen--msg" data-pass="${esc(who)}">
    <header class="top"><h1 class="title">Rodada ${r.n}</h1>${menuButton()}</header>
    <div class="paper tilt-l"><div class="slip slip--msg">
      <span class="slip-small">Passe o celular para</span>
      <span class="slip-big" data-fit data-pass-name>${name}</span>
      <span class="slip-small">${what}</span>
    </div></div>
    <p class="muted" data-progress>${done}</p>
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-ready">Sou ${name}</button>
    </div>
  </section>`;
}

function viewLocalCard(r, who) {
  const name = S.local.names[who];
  const last = r.at === r.participants.length - 1;
  return `
  <section class="screen screen--round" data-round="${r.n}" data-card-of="${esc(who)}">
    <header class="top"><h1 class="title">${esc(name)}, sua carta</h1></header>
    ${secretSlip(L.cardFor(r, who), r.n, localPeople())}
    <p class="muted">Segure o papel pra ver e solte pra esconder. Depois, passe o celular.</p>
    ${r.similar ? '<p class="muted">Alguém recebeu uma palavra parecida e não sabe que é o impostor. Pode ser você.</p>' : ''}
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-seen">${last ? 'Já vi. Começar a rodada' : 'Já vi. Passar adiante'}</button>
    </div>
  </section>`;
}

function viewLocalPlaying(r) {
  const G = S.local;
  const nImp = r.impostors.length;
  return `
  <section class="screen screen--round" data-round="${r.n}">
    <header class="top"><h1 class="title">Rodada ${r.n}</h1>${menuButton()}</header>
    <div class="stack-tight">
      <p class="first" data-first>Quem começa: ${esc(G.names[r.first])}.</p>
      <p class="muted">Cada um fala uma palavra ligada à sua, seguindo a roda. Depois de uma ou duas voltas, votem.</p>
      ${nImp > 1 ? `<p class="muted">Nesta rodada são ${nImp} impostores.</p>` : ''}
      ${r.similar ? '<p class="muted">Alguém recebeu uma palavra parecida e não sabe que é o impostor.</p>' : ''}
    </div>
    ${timerBlock(r, 'local-timer-go')}
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-vote">${r.vote === 'point' ? 'Hora de apontar' : 'Votar'}</button>
      <button class="link" type="button" data-act="local-skip">Revelar sem votar</button>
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
  const q = limit > 1 ? `${name}, quem são os impostores?` : `${name}, quem é o impostor?`;
  return `
  <section class="screen screen--vote" data-round="${r.n}" data-voter="${esc(who)}">
    <header class="top"><h1 class="title">Votação da rodada ${r.n}</h1></header>
    ${localBallot(r, who, q, limit > 1 ? `Circule até ${limit} nomes. Ninguém mais vê o seu voto.` : 'Ninguém mais vê o seu voto.')}
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-confirm" ${S.localPick.length ? '' : 'disabled'}>Confirmar voto</button>
    </div>
  </section>`;
}

function viewLocalPoint(r) {
  const limit = L.voteLimit(r);
  const q = limit > 1 ? `Em quem a roda apontou? (até ${limit})` : 'Em quem a roda apontou?';
  return `
  <section class="screen screen--vote" data-round="${r.n}" data-pointing>
    <header class="top"><h1 class="title">Rodada ${r.n}: apontem!</h1>${menuButton()}</header>
    <p class="lead">Contem até três e apontem todos juntos pra quem acham que é ${limit > 1 ? 'impostor' : 'o impostor'}.</p>
    ${localBallot(r, null, q, 'Marque quem levou mais dedos. Se ficou dividido, é empate.')}
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-confirm">${S.localPick.length ? 'Confirmar' : 'Deu empate'}</button>
      <button class="link" type="button" data-act="local-skip">Revelar sem votar</button>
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
    <header class="top"><h1 class="title">Rodada ${r.n}</h1>${menuButton()}</header>
    ${localVerdict(r, 'guess')}
    ${impostorSlip(r, localPeople(), null)}
    <p class="lead">Passe o celular para ${name} chutar a palavra.</p>
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-ready">Sou ${name}</button>
      <button class="btn btn-ghost" type="button" data-act="local-show-word">Mostrar a palavra agora</button>
    </div>
  </section>`;
}

function viewLocalGuess(r, who) {
  return `
  <section class="screen screen--guess" data-round="${r.n}" data-guesser="${esc(who)}">
    <header class="top"><h1 class="title">${esc(S.local.names[who])}, seu palpite</h1></header>
    <form class="stack" data-form="local-guess" novalidate>
      <label class="field">
        <span class="field-label">${r.similar ? 'Qual era a palavra da roda?' : 'Qual era a palavra?'}</span>
        <input id="palpite" name="palpite" maxlength="30" required autocomplete="off" autocapitalize="sentences"
          spellcheck="false" enterkeyhint="send" placeholder="Seu palpite">
      </label>
      <p class="muted">${r.similar ? 'A sua palavra era parecida, mas não era a mesma. ' : ''}Você tem uma chance.</p>
      <button class="btn btn-primary" type="submit">Chutar</button>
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
    <header class="top"><h1 class="title">Rodada ${r.n}</h1>${menuButton()}</header>
    ${localVerdict(r, 'reveal')}
    ${impostorSlip(r, players, null)}
    <div class="paper tilt-l drop drop--late"><div class="slip">
      <span class="face-label">${r.similar ? 'A palavra da roda era' : 'A palavra era'}</span>
      <span class="word" data-word data-fit>${esc(r.word)}</span>
      ${r.similar && r.impWord ? `<span class="slip-small imp-word">${multi ? 'os impostores tinham' : 'o impostor tinha'} <span data-imp-word>${esc(r.impWord)}</span></span>` : ''}
    </div></div>
    ${guessesBlock(r, o, players, null, true)}
    ${o.rows.length && !r.pointed ? tallySlip(r, o, players, null) : ''}
    ${score ? `<section>
      <h2 class="section-title">Placar</h2>
      ${scoreSlip(score, null, { delta: true })}
    </section>` : ''}
    <div class="actions">
      <button class="btn btn-primary" type="button" data-act="local-start" ${L.canStart(G) ? '' : 'disabled'}>Próxima rodada</button>
      <button class="btn btn-ghost" type="button" data-act="local-setup">Mudar roda e opções</button>
    </div>
  </section>`;
}

export {
  localPass, viewLocalCard, viewLocalGuess, viewLocalGuessPass, viewLocalPlaying, viewLocalPoint,
  viewLocalReveal, viewLocalSetup, viewLocalVote,
};
