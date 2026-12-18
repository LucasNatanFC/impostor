// Telas da sala com QR: sala, rodada, votação, palpite, revelação e juiz.
import { ALL, LEVELS, levelOf, shownCatId } from '../../game/words.js';
import { asList, joinNames, tally, outcome, verdictText, POINTS } from '../../game/rules.js';
import * as L from '../../game/local.js';
import { esc, inPlay, judgeOn, maxImpFor, minPlayers, nameIn, pcClass, pcOf, pcStyle, similarOn, voteLimit } from '../core.js';
import { S, guestAds, shownCats } from '../state.js';
import { cardFor, inviteUrl, scoreFor } from '../host.js';
import { appInvite, myTargets, votedIds } from '../player.js';
import { TIMER_LABEL, timerBlock } from '../timer.js';
import { menuButton, qrSvg, rosterSlip } from './home.js';
import { chip, limitNote, lockAttr, lockNote } from './limits.js';

function viewLobby() {
  const H = S.host;
  const n = H.players.length;
  const missing = Math.max(0, minPlayers(H) - n);
  const maxImp = maxImpFor(H);
  const imp = Math.min(H.settings.impostors, maxImp);
  const level = levelOf(H.settings.level);
  const score = scoreFor(H);
  const r = H.round;
  const ready = H.broker != null;
  const extra = judgeOn(H) ? 1 : 0; // o juiz não conta na rodada
  const impNote = maxImp === 1 ? `Com ${6 + extra} pessoas ou mais, dá pra ter 2.` : maxImp === 2 ? `Com ${9 + extra} pessoas ou mais, dá pra ter 3.` : '';
  const faltam = missing === 1 ? 'Falta 1 pessoa' : `Faltam ${missing} pessoas`;

  let actions;
  if (!r) {
    actions = missing
      ? `<button class="btn btn-primary" type="button" disabled>${faltam}</button>`
      : `<button class="btn btn-primary" type="button" data-act="start">Começar rodada</button>`;
  } else if (r.phase === 'reveal') {
    actions = `
      <button class="btn btn-primary" type="button" data-act="start" ${missing ? 'disabled' : ''}>${missing ? faltam : 'Próxima rodada'}</button>
      <button class="btn btn-ghost" type="button" data-act="round">Ver resultado da rodada ${r.n}</button>`;
  } else {
    const back = r.phase === 'voting' ? 'Voltar pra votação' : r.phase === 'guess' ? 'Voltar pro palpite' : `Voltar pra rodada ${r.n}`;
    actions = `
      <button class="btn btn-primary" type="button" data-act="round">${back}</button>
      <button class="btn btn-ghost" type="button" data-act="start" ${missing ? 'disabled' : ''}>Sortear outra rodada</button>`;
  }

  return `
  <section class="screen screen--lobby" data-room="${esc(H.room)}">
    <header class="top"><h1 class="title">Sua sala</h1>${menuButton()}</header>

    <div class="qr">
      <div class="paper qr-paper">
        <div class="slip slip--qr" ${ready ? `data-invite="${esc(inviteUrl())}"` : ''}>
          ${ready ? qrSvg(inviteUrl()) : '<span class="slip-small">Preparando a sala…</span>'}
          <p class="qr-caption">Aponte a câmera pra entrar</p>
        </div>
      </div>
      <button class="btn btn-ghost btn-small" type="button" data-act="share" ${ready ? '' : 'disabled'}>Mandar convite por link</button>
    </div>

    <section>
      <h2 class="section-title">Na roda <span class="count">${n}</span></h2>
      ${rosterSlip(H.players, H.id, true)}
      ${limitNote(n)}
    </section>
    ${score ? `<section>
      <h2 class="section-title">Placar <span class="count">${score.rounds} ${score.rounds === 1 ? 'rodada' : 'rodadas'}</span></h2>
      ${scoreSlip(score, H.id)}
    </section>` : ''}

    <section class="settings" aria-label="Ajustes da rodada">
      <div>
        <h2 class="section-title">Tema das palavras</h2>
        <div class="chips" role="group" aria-label="Tema das palavras">
          ${[ALL, ...shownCats()].map((c) => chip('cat', c.id, c.label, shownCatId(H.settings.cat) === c.id, 'data-act="cat" data-cat')).join('')}
        </div>
      </div>
      <div>
        <h2 class="section-title">Dificuldade</h2>
        <div class="chips" role="group" aria-label="Dificuldade das palavras">
          ${LEVELS.map((l) => chip('level', l.id, l.label, level === l.id, 'data-act="level" data-level', 'chip--level')).join('')}
        </div>
        <p class="row-sub level-note" data-level-note>${LEVELS.find((l) => l.id === level).note}${judgeOn(H) ? ' No modo juiz, vale pras sugestões do juiz.' : ''}</p>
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
        <input class="switch" type="checkbox" data-act="similar" ${lockAttr('mode', 'similar')} ${similarOn(H) ? 'checked' : ''}>
      </label>
      ${similarOn(H) ? '' : `<label class="row">
        <span><span class="row-title">Dica pro impostor</span><span class="row-sub">Ele fica sabendo o tema da palavra.</span></span>
        <input class="switch" type="checkbox" data-act="hint" ${H.settings.hint ? 'checked' : ''}>
      </label>`}
      <label class="row">
        <span><span class="row-title">Juiz escolhe a palavra${lockNote('mode', 'judge')}</span><span class="row-sub">A cada rodada, alguém é sorteado pra escrever a palavra e fica de fora. Precisa de 4 pessoas.</span></span>
        <input class="switch" type="checkbox" data-act="judge" ${lockAttr('mode', 'judge')} ${judgeOn(H) ? 'checked' : ''}>
      </label>
      <div>
        <h2 class="section-title">Cronômetro</h2>
        <div class="chips" role="group" aria-label="Tempo da rodada">
          ${L.TIMERS.map((t) => `<button class="chip" type="button" data-act="timer" data-t="${t}" aria-pressed="${(H.settings.timer || 0) === t}">${TIMER_LABEL[t]}</button>`).join('')}
        </div>
        <p class="row-sub level-note">Quem criou a sala começa a contar, e o tempo aparece no celular de todo mundo.</p>
      </div>
    </section>

    <div class="actions actions--sticky">${actions}</div>
  </section>`;
}

// O que o juiz vê ao segurar o papel: a palavra e quem é o impostor.
function judgeFace(card, players) {
  const names = joinNames((card.impostors || []).map((id) => nameIn(players, id)));
  const multi = (card.impostors || []).length > 1;
  return `<span class="face face--judge">
       <span class="face-label">A palavra</span>
       <span class="word" data-fit>${esc(card.word)}</span>
       <span class="judge-imp">${multi ? 'Impostores' : 'Impostor'}: <span data-judge-imps>${esc(names)}</span></span>
       ${card.impWord ? `<span class="judge-impword">com a palavra <span data-judge-impword>${esc(card.impWord)}</span></span>` : ''}
     </span>`;
}

function secretSlip(card, n, players) {
  if (!card) {
    return `<div class="paper"><div class="slip slip--secret is-waiting">
      <span class="cover"><span class="cover-main">Recebendo sua palavra…</span></span>
    </div></div>`;
  }
  const judge = card.role === 'judge';
  let face;
  if (judge) face = judgeFace(card, players);
  else if (card.role === 'impostor') {
    face = `<span class="face face--imp">
         <span class="imp" data-fit>${card.multi ? 'Você é um dos impostores' : 'Você é o impostor'}</span>
         ${card.hint ? `<span class="hint">Tema: ${esc(card.hint)}</span>` : ''}
         <span class="face-note">Dá o migué: descubra a palavra sem se entregar.</span>
       </span>`;
  } else {
    face = `<span class="face face--word">
         <span class="face-label">Sua palavra</span>
         <span class="word" data-fit>${esc(card.word)}</span>
       </span>`;
  }
  const sub = judge ? 'a palavra e quem é o impostor' : `sua palavra da rodada ${n}`;
  return `<div class="paper"><button type="button" class="slip slip--secret" data-slip aria-pressed="false" aria-label="Segure pra ver ${sub}">
    <span class="cover"><span class="cover-main">Segure pra ver</span><span class="cover-sub">${sub}</span></span>
    ${face}
  </button></div>`;
}

function viewRound(isHost) {
  const r = isHost ? S.host.round : S.view.round;
  const players = isHost ? S.host.players : S.view.players;
  const myId = isHost ? S.host.id : S.me.id;
  const card = isHost ? cardFor(S.host.id) : S.card?.n === r.n ? S.card : null;
  const first = r.first === myId ? 'Você começa.' : `Quem começa: ${esc(nameIn(players, r.first))}.`;
  const iJudge = r.judge === myId;
  const nImp = voteLimit(r);
  const how = iJudge
    ? 'Você é o juiz: está fora desta rodada. Acompanhe as dicas e, no fim, confira se o impostor acerta a palavra.'
    : 'Cada um fala uma palavra ligada à sua, seguindo a roda. Depois de uma ou duas voltas, abram a votação.';
  const impNote = nImp > 1 ? `<p class="muted" data-imp-count>Nesta rodada são ${nImp} impostores. Na votação, dá pra circular até ${nImp} nomes.</p>` : '';
  return `
  <section class="screen screen--round" data-round="${r.n}">
    <header class="top"><h1 class="title">${iJudge ? `Rodada ${r.n}: você é o juiz` : `Rodada ${r.n}`}</h1>${menuButton()}</header>
    ${secretSlip(card, r.n, players)}
    <div class="stack-tight">
      <p class="first" data-first>${first}</p>
      <p class="muted">${how}</p>
      ${impNote}
      ${r.similar && !iJudge ? '<p class="muted" data-similar-note>Alguém recebeu uma palavra parecida e não sabe que é o impostor. Pode ser você.</p>' : ''}
      ${r.judge && !iJudge ? `<p class="muted" data-judge-note>${esc(nameIn(players, r.judge))} é o juiz e está fora desta rodada.</p>` : ''}
    </div>
    ${timerBlock(r, isHost ? 'timer-go' : null)}
    ${isHost
      ? `<div class="actions">
           <button class="btn btn-primary" type="button" data-act="vote-open">Abrir votação</button>
           <button class="btn btn-ghost" type="button" data-act="lobby">Sala e QR code</button>
           <button class="link" type="button" data-act="reveal">Revelar sem votar</button>
         </div>`
      : `<p class="muted foot">Quando ${esc(S.view.host.name)} abrir a votação, ela aparece aqui.</p>`}
  </section>`;
}

// Papelzinho pequeno pra relembrar a própria palavra durante a votação.
function miniSlip(card, players) {
  if (!card) return '';
  const judge = card.role === 'judge';
  let face;
  if (judge) face = judgeFace(card, players);
  else if (card.role === 'impostor') face = `<span class="face face--imp"><span class="imp" data-fit>${card.multi ? 'Você é um dos impostores' : 'Você é o impostor'}</span></span>`;
  else face = `<span class="face face--word"><span class="word" data-fit>${esc(card.word)}</span></span>`;
  const label = judge ? 'Segure pra lembrar a palavra e o impostor' : 'Segure pra lembrar sua palavra';
  return `<div class="paper"><button type="button" class="slip slip--secret slip--mini${judge ? ' slip--mini-judge' : ''}" data-slip aria-pressed="false" aria-label="${label}">
    <span class="cover"><span class="cover-main">${label}</span></span>
    ${face}
  </button></div>`;
}

function viewVote(isHost) {
  const r = isHost ? S.host.round : S.view.round;
  const players = isHost ? S.host.players : S.view.players;
  const myId = isHost ? S.host.id : S.me.id;
  const iJudge = r.judge === myId;
  const present = (id) => players.some((p) => p.id === id);
  const limit = voteLimit(r);
  const multi = limit > 1;
  const mine = isHost ? asList(r.votes?.[myId]) : myTargets(r);
  const full = multi && mine.length >= limit;
  const voted = isHost ? Object.keys(r.votes || {}).filter((id) => asList(r.votes[id]).length) : votedIds(r);
  const voters = inPlay(r).filter(present); // o juiz não vota nem recebe voto
  const done = voters.filter((id) => voted.includes(id));
  const missing = voters.filter((id) => !voted.includes(id)).map((id) => (id === myId ? 'você' : nameIn(players, id)));
  const options = voters.filter((id) => id !== myId);
  const card = isHost ? cardFor(S.host.id) : S.card?.n === r.n ? S.card : null;

  const progress = !missing.length
    ? 'Todo mundo já votou.'
    : missing.length <= 3
      ? `${done.length} de ${voters.length} votaram. ${missing.length > 1 ? 'Faltam' : 'Falta'} ${esc(joinNames(missing))}.`
      : `${done.length} de ${voters.length} votaram.`;

  const ballot = iJudge
    ? `<div class="paper"><div class="slip slip--judge">
         <span class="slip-big" data-fit>Você é o juiz</span>
         <span class="slip-small" data-judge-novote>Nesta rodada você não vota. Só acompanha.</span>
       </div></div>
       <p class="muted" data-progress>${progress}</p>`
    : `<div class="stack-tight">
         <p class="first" data-myvote>${mine.length
           ? `Seu voto: ${esc(joinNames(mine.map((id) => nameIn(players, id))))}.`
           : multi ? `Circule até ${limit} nomes.` : 'Toque em quem você acha que é o impostor.'}</p>
         <p class="muted" data-progress>${!mine.length ? '' : !multi ? 'Dá pra mudar até a revelação. '
           : full ? 'Pra trocar, toque num nome circulado. ' : `Dá pra circular mais ${limit - mine.length}. `}${progress}</p>
       </div>
       <div class="paper paper--peek">${eFace('desconfiado', 'e-peek')}<div class="slip slip--vote">
         <p class="vote-q" id="vote-q">${multi ? 'Quem são os impostores?' : 'Quem é o impostor?'}</p>
         <ul class="vote-list" role="${multi ? 'group' : 'radiogroup'}" aria-labelledby="vote-q">
           ${options.map((id) => {
             const on = mine.includes(id);
             const off = full && !on; // já circulou o máximo: só dá pra desmarcar
             return `<li><button type="button" class="vote-opt${pcClass(players, id)}"${pcOf(players, id)} role="${multi ? 'checkbox' : 'radio'}" aria-checked="${on}"${off ? ' aria-disabled="true"' : ''} data-act="vote" data-id="${esc(id)}"><span class="nm">${esc(nameIn(players, id))}</span></button></li>`;
           }).join('')}
         </ul>
       </div></div>`;

  return `
  <section class="screen screen--vote" data-round="${r.n}">
    <header class="top"><h1 class="title">Votação da rodada ${r.n}</h1>${menuButton()}</header>
    ${ballot}
    ${miniSlip(card, players)}
    ${isHost
      ? `<div class="actions">
           <button class="btn btn-primary" type="button" data-act="reveal">Revelar resultado</button>
           <button class="btn btn-ghost" type="button" data-act="lobby">Sala e QR code</button>
         </div>`
      : `<p class="muted foot">Quando ${esc(S.view.host.name)} revelar, o resultado aparece aqui.</p>`}
  </section>`;
}

function tallySlip(r, t, players, myId) {
  const who = (id) => (id === myId ? 'você' : nameIn(players, id));
  const lines = t.rows.map(({ target, voters }) => `
      <li class="tally-row${pcClass(players, target)}"${pcOf(players, target)}><span class="nm${r.impostors.includes(target) ? ' is-imp' : ''}">${esc(nameIn(players, target))}${target === myId ? ' (você)' : ''}</span><span class="n-votes">${voters.length} ${voters.length === 1 ? 'voto' : 'votos'}</span></li>
      <li class="tally-by"><span>de ${esc(joinNames(voters.map(who)))}</span></li>`).join('');
  return `
    <section>
      <h2 class="section-title">Votos</h2>
      <div class="paper"><ul class="slip slip--list slip--tally" data-tally>${lines}</ul></div>
    </section>`;
}

// Placar: quem tem quantos pontos (e quanto ganhou nesta rodada, na revelação).
function scoreSlip(score, myId, { delta = false, plain = false } = {}) {
  const rows = score.rows.map((x) => `
      <li class="score-row${x.id === myId ? ' is-me' : ''}${Number.isInteger(x.c) ? ' has-pc' : ''}"${pcStyle(x.c)}><span class="nm">${esc(x.name)}${x.id === myId ? ' (você)' : ''}</span>${delta && x.delta ? `<span class="delta">+${x.delta}</span>` : ''}<span class="pts">${x.pts} ${x.pts === 1 ? 'pt' : 'pts'}</span></li>`).join('');
  if (plain) return `<ol class="score-list" data-score>${rows}</ol>`;
  return `<div class="paper"><ol class="slip slip--list slip--score" data-score>${rows}</ol></div>`;
}

function awardsList(score) {
  if (!score?.awards?.length) return '';
  return `<ul class="awards" data-awards>${score.awards.map((a) => `
      <li><span class="award-title">${esc(a.title)}</span><span class="award-who">${esc(joinNames(a.names))}</span><span class="award-desc">${esc(a.desc)}</span></li>`).join('')}</ul>`;
}

const POINTS_HELP = `
  <ul class="points-help">
    <li>Votou certo num impostor: +${POINTS.correct}</li>
    <li>Impostor que a roda não pegou: +${POINTS.escaped}</li>
    <li>Impostor pego que acerta a palavra: +${POINTS.stole}</li>
  </ul>`;

const roundOf = (isHost) => (isHost ? S.host.round : S.view.round);
const playersOf = (isHost) => (isHost ? S.host.players : S.view.players);
const myIdOf = (isHost) => (isHost ? S.host.id : S.me.id);

// As caras do É (o mascote do ícone). A cara do resultado é a mesma pra toda a roda e só sai
// depois que o impostor já foi revelado, então não entrega ninguém.
const E_FACES = {
  nervoso: [508, 776],
  flagra: [365, 480],
  assobiando: [278, 480],
  rindo: [305, 480],
  desconfiado: [266, 480],
};
const VERDICT_FACE = {
  guess: 'nervoso', // a roda pegou e o impostor vai chutar a palavra
  partial: 'nervoso',
  caught: 'flagra',
  missed: 'assobiando', // o migué colou
  tie: 'assobiando',
  stolen: 'rindo', // pego, mas acertou a palavra e roubou a vitória
};

function eFace(face, cls) {
  const [w, h] = E_FACES[face];
  return `<img class="${cls}" src="icons/e-${face}.png" alt="" width="${w}" height="${h}" decoding="async" data-face="${face}">`;
}

function verdictBlock(v, kind) {
  if (!v) return '';
  const face = VERDICT_FACE[kind];
  const txt = `<p class="verdict-main" data-verdict="${kind}">${esc(v[0])}</p>${v[1] ? `<p class="muted" data-verdict-sub>${esc(v[1])}</p>` : ''}`;
  if (!face) return `<div class="verdict">${txt}</div>`;
  return `<div class="verdict has-face">${eFace(face, 'e-face')}<div class="verdict-txt">${txt}</div></div>`;
}

function impostorSlip(r, players, myId) {
  const names = r.impostors.map((id) => (id === myId ? 'você' : nameIn(players, id)));
  return `<div class="paper tilt-r drop"><div class="slip slip--reveal">
      <span class="face-label">${r.impostors.length > 1 ? 'Os impostores eram' : 'O impostor era'}</span>
      <span class="reveal-name" data-impostors data-fit>${esc(joinNames(names))}</span>
    </div></div>`;
}

// Depois da votação: a roda já sabe quem era o impostor, mas a palavra continua escondida
// até quem foi pego chutar.
function viewGuess(isHost) {
  const r = roundOf(isHost);
  const players = playersOf(isHost);
  const myId = myIdOf(isHost);
  const nameOf = (id) => nameIn(players, id);
  const guessers = asList(r.guessers);
  const guessed = isHost ? Object.keys(r.guesses || {}) : asList(r.guessed);
  const view = { ...r, guesses: {}, guessed };
  const o = outcome(view);
  const v = verdictText(view, o, myId, nameOf, 'guess');
  const iGuess = guessers.includes(myId);
  const myGuess = isHost ? r.guesses?.[myId]?.text : S.me.guess?.n === r.n ? S.me.guess.text : null;
  const waiting = guessers.filter((id) => !guessed.includes(id) && !(id === myId && myGuess));
  const who = (id) => (id === myId ? 'você' : nameOf(id));
  let body;
  if (iGuess && !myGuess) {
    body = `<form class="stack" data-form="guess" novalidate>
        <label class="field">
          <span class="field-label">${r.similar ? 'Qual era a palavra da roda?' : 'Qual era a palavra?'}</span>
          <input id="palpite" name="palpite" maxlength="30" required autocomplete="off" autocapitalize="sentences"
            spellcheck="false" enterkeyhint="send" placeholder="Seu palpite">
        </label>
        <p class="muted">${r.similar ? 'A sua palavra era parecida, mas não era a mesma. ' : ''}Você tem uma chance.</p>
        <button class="btn btn-primary" type="submit">Chutar</button>
      </form>`;
  } else {
    const lines = guessers.map((id) => {
      const done = !waiting.includes(id);
      return `<li class="${done ? '' : 'is-off'}"${pcOf(players, id)}><span class="dot" aria-hidden="true"></span><span class="nm">${esc(id === myId ? 'Você' : nameOf(id))}</span><span class="tag">${done ? 'já chutou' : 'pensando…'}</span></li>`;
    }).join('');
    body = `${myGuess ? `<p class="lead" data-my-guess>Seu palpite: “${esc(myGuess)}”.</p>` : ''}
      <div class="paper"><ul class="slip slip--list" data-guessers aria-label="Quem vai chutar">${lines}</ul></div>
      <p class="muted" data-guess-wait>${waiting.length
        ? `A palavra aparece quando ${esc(joinNames(waiting.map(who)))} ${waiting.length > 1 ? 'chutarem' : 'chutar'}.`
        : 'Mostrando a palavra…'}</p>`;
  }
  const t = tally(r);
  return `
  <section class="screen screen--guess" data-round="${r.n}">
    <header class="top"><h1 class="title">Rodada ${r.n}</h1>${menuButton()}</header>
    ${verdictBlock(v, 'guess')}
    ${impostorSlip(r, players, myId)}
    ${body}
    ${t.rows.length ? tallySlip(r, t, players, myId) : ''}
    ${isHost
      ? `<div class="actions">
           <button class="btn btn-ghost" type="button" data-act="reveal-word">Mostrar a palavra agora</button>
           <p class="row-sub">Pula o palpite de quem ainda não chutou.</p>
           <button class="btn btn-ghost" type="button" data-act="lobby">Sala e QR code</button>
         </div>`
      : ''}
  </section>`;
}

function guessesBlock(r, o, players, myId, decider) {
  if (!o.guessers.length) return '';
  const rows = o.guessers.map((id) => {
    const g = r.guesses?.[id];
    const right = o.right.includes(id);
    const name = id === myId ? 'Você' : nameIn(players, id);
    const rule = decider && g
      ? `<li class="guess-rule"><span class="row-sub">Valeu?</span>
           <button class="chip chip--mini" type="button" data-act="rule" data-id="${esc(id)}" data-ok="1" aria-pressed="${right}">Valeu</button>
           <button class="chip chip--mini" type="button" data-act="rule" data-id="${esc(id)}" data-ok="0" aria-pressed="${!right}">Não valeu</button>
         </li>`
      : '';
    return `<li class="guess-row${pcClass(players, id)}"${pcOf(players, id)} data-guess="${esc(id)}"><span class="nm">${esc(name)}</span><span class="guess-text">${g ? `“${esc(g.text)}”` : 'não chutou'}</span>${g ? `<span class="tag ${right ? 'is-right' : 'is-wrong'}">${right ? 'acertou' : 'errou'}</span>` : ''}</li>${rule}`;
  }).join('');
  return `
    <section>
      <h2 class="section-title">${o.guessers.length > 1 ? 'Palpites' : 'Palpite'}</h2>
      <div class="paper"><ul class="slip slip--list slip--guesses" data-guesses>${rows}</ul></div>
      ${decider && o.guessers.some((id) => r.guesses?.[id]) ? '<p class="row-sub note">Você decide se o palpite vale. O app já aceita diferença de acento, maiúscula e plural.</p>' : ''}
    </section>`;
}

function viewReveal(isHost) {
  const r = roundOf(isHost);
  const players = playersOf(isHost);
  const myId = myIdOf(isHost);
  const nameOf = (id) => nameIn(players, id);
  const o = outcome(r);
  const v = verdictText(r, o, myId, nameOf, 'reveal');
  const multi = r.impostors.length > 1;
  const wasMe = r.impostors.includes(myId);
  const decider = isHost || r.judge === myId;
  const score = isHost ? scoreFor(S.host) : S.view.score;
  const kind = o.stolen ? 'stolen' : o.verdict || 'none';
  return `
  <section class="screen screen--reveal" data-round="${r.n}">
    <header class="top"><h1 class="title">Rodada ${r.n}</h1>${menuButton()}</header>
    ${verdictBlock(v, kind)}
    ${impostorSlip(r, players, myId)}
    <div class="paper tilt-l drop drop--late"><div class="slip">
      <span class="face-label">${r.similar ? 'A palavra da roda era' : 'A palavra era'}</span>
      <span class="word" data-word data-fit>${esc(r.word)}</span>
      ${r.similar && r.impWord ? `<span class="slip-small imp-word">${multi ? 'os impostores tinham' : 'o impostor tinha'} <span data-imp-word>${esc(r.impWord)}</span></span>` : ''}
      ${r.judge ? `<span class="slip-small" data-chosen-by>escolhida por ${esc(r.judge === myId ? 'você' : nameOf(r.judge))}</span>` : ''}
    </div></div>
    ${!v && wasMe ? `<p class="lead">${multi ? 'Você era um dos impostores.' : 'Você era o impostor.'} Enganou a roda?</p>` : ''}
    ${guessesBlock(r, o, players, myId, decider)}
    ${o.rows.length ? tallySlip(r, o, players, myId) : ''}
    ${score ? `<section>
      <h2 class="section-title">Placar</h2>
      ${scoreSlip(score, myId, { delta: true })}
    </section>` : ''}
    ${isHost
      ? `<div class="actions">
           <button class="btn btn-primary" type="button" data-act="start" ${S.host.players.length < minPlayers(S.host) ? 'disabled' : ''}>Próxima rodada</button>
           <button class="btn btn-ghost" type="button" data-act="lobby">Sala e QR code</button>
         </div>`
      : `<p class="muted foot">${r.participants.includes(myId) ? `Esperando ${esc(S.view.host.name)} começar a próxima rodada.` : `Você entra na próxima rodada, quando ${esc(S.view.host.name)} começar.`}</p>
         ${guestAds.reveals() >= 2 ? appInvite('reveal') : ''}`}
  </section>`;
}

// Modo juiz, antes da palavra existir: o juiz escreve, os outros esperam.
function viewChoosing(isHost) {
  const r = isHost ? S.host.round : S.view.round;
  const players = isHost ? S.host.players : S.view.players;
  const myId = isHost ? S.host.id : S.me.id;
  if (r.judge === myId) return viewJudgePick(isHost, r);
  const judge = players.find((p) => p.id === r.judge);
  const note = judge && !judge.on
    ? `${esc(judge.name)} está sem conexão.${isHost ? ' Dá pra sortear outra pessoa.' : ''}`
    : 'Quando a palavra estiver pronta, ela aparece aqui.';
  return `
  <section class="screen screen--choosing" data-round="${r.n}">
    <header class="top"><h1 class="title">Rodada ${r.n}</h1>${menuButton()}</header>
    <div class="paper tilt-r"><div class="slip slip--judge">
      <span class="face-label">Juiz da rodada</span>
      <span class="slip-big" data-judge data-fit>${esc(judge?.name ?? 'alguém')}</span>
      <span class="slip-small">está escolhendo a palavra…</span>
    </div></div>
    <p class="muted">${note}</p>
    ${isHost
      ? `<div class="actions">
           <button class="btn btn-ghost" type="button" data-act="judge-redraw">Sortear outro juiz</button>
           <button class="btn btn-ghost" type="button" data-act="lobby">Sala e QR code</button>
         </div>`
      : ''}
  </section>`;
}

function viewJudgePick(isHost, r) {
  const similar = isHost ? similarOn(S.host) : !!S.view.similar;
  const hint = !similar && (isHost ? !!S.host.settings.hint : S.view.hint !== false);
  const sent = !isHost && S.me.judgeWord?.n === r.n && S.me.judgeWord?.draw === r.draw;
  const form = sent
    ? `<p class="lead" data-sent>Palavra enviada. Começando a rodada…</p>`
    : `<form class="stack" data-form="judge" novalidate>
        <label class="field">
          <span class="field-label">${similar ? 'A palavra da roda' : 'A palavra'}</span>
          <input id="palavra" name="palavra" maxlength="30" required autocomplete="off" autocapitalize="sentences"
            spellcheck="false" enterkeyhint="${hint || similar ? 'next' : 'send'}" placeholder="${similar ? 'Ex.: carro' : 'Ex.: pipoca'}">
        </label>
        ${similar
          ? `<label class="field">
              <span class="field-label">A palavra do impostor, parecida</span>
              <input id="palavra-impostor" name="impostor" maxlength="30" required autocomplete="off" autocapitalize="sentences"
                spellcheck="false" enterkeyhint="send" placeholder="Ex.: ônibus">
            </label>`
          : ''}
        ${hint
          ? `<label class="field">
              <span class="field-label">Tema, a dica pro impostor (opcional)</span>
              <input id="tema" name="tema" maxlength="24" autocomplete="off" autocapitalize="sentences"
                enterkeyhint="send" placeholder="Ex.: comida">
            </label>`
          : ''}
        <button class="link" type="button" data-act="suggest">${similar ? 'Sugerir as duas palavras' : 'Sugerir uma palavra'}</button>
        <button class="btn btn-primary" type="submit">Mandar pra roda</button>
      </form>`;
  return `
  <section class="screen screen--judge" data-round="${r.n}">
    <header class="top"><h1 class="title">Rodada ${r.n}</h1>${menuButton()}</header>
    <div class="paper tilt-l"><div class="slip slip--judge">
      <span class="slip-big" data-fit>Você é o juiz</span>
      <span class="slip-small">desta rodada</span>
    </div></div>
    <p class="muted">${similar ? 'Escreva a palavra da roda e uma parecida pro impostor.' : 'Escreva a palavra da rodada.'} Você fica de fora: não recebe palavra nem vota, mas vai saber quem é o impostor.</p>
    ${form}
    ${sent ? '' : `<button class="btn btn-ghost" type="button" data-act="judge-pass">Passar pra outra pessoa</button>`}
  </section>`;
}

function viewWait() {
  const v = S.view;
  const r = v.round;
  const midRound = (r?.phase === 'playing' || r?.phase === 'voting') && !r.participants.includes(S.me.id);
  const lead = midRound
    ? `${r.phase === 'voting' ? 'A rodada está na votação.' : 'A rodada já começou.'} Você entra na próxima.`
    : Number.isInteger(v.limit) && v.limit > 0
      ? `Você está na roda. A sala grátis vai até ${v.limit} pessoas e agora tem ${v.players.length}. Esperando ${esc(v.host.name)} liberar a sala ou tirar alguém.`
      : `Você está na roda. Quando ${esc(v.host.name)} começar a rodada, sua palavra aparece aqui.`;
  return `
  <section class="screen screen--wait">
    <header class="top"><h1 class="title">Sala de ${esc(v.host.name)}</h1>${menuButton()}</header>
    <p class="lead" data-wait>${lead}</p>
    <section>
      <h2 class="section-title">Na roda <span class="count">${v.players.length}</span></h2>
      ${rosterSlip(v.players, S.me.id, false)}
    </section>
  </section>`;
}

function viewMessage(title, body, primary, secondary, extra = '') {
  return `
  <section class="screen screen--msg">
    <div class="paper tilt-l"><div class="slip slip--msg">
      <span class="slip-big" data-fit>${title}</span>
      ${body ? `<span class="slip-small">${body}</span>` : ''}
    </div></div>
    <div class="actions">
      ${primary ? `<button class="btn btn-primary" type="button" data-act="${primary.act}">${primary.label}</button>` : ''}
      ${secondary ? `<button class="btn btn-ghost" type="button" data-act="${secondary.act}">${secondary.label}</button>` : ''}
    </div>
    ${extra}
  </section>`;
}

export {
  POINTS_HELP, awardsList, eFace, guessesBlock, impostorSlip, scoreSlip, secretSlip, tallySlip,
  verdictBlock, viewChoosing, viewGuess, viewLobby, viewMessage, viewReveal, viewRound, viewVote,
  viewWait,
};
