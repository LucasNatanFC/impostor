// Regras do jogo que não dependem da tela: contagem de votos, palpite do impostor,
// resultado da rodada, pontos do placar e prêmios. Tudo aqui é testável no Node.

// Nome de jogador: espaços arrumados, no máximo 20 letras.
export const cleanName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 20);

// Palavra escrita à mão (juiz, palpite, tema): espaços arrumados e a primeira letra
// maiúscula, como as da lista.
export function cleanWord(s, max = 30) {
  const w = String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  return w && w.charAt(0).toLocaleUpperCase('pt-BR') + w.slice(1);
}

// Quantos impostores cabem numa rodada com n pessoas jogando.
export const maxImpostors = (n) => (n >= 9 ? 3 : n >= 6 ? 2 : 1);

export const asList = (v) => (Array.isArray(v) ? v : v ? [v] : []);

export function joinNames(names) {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`;
}

// Pontos de cada coisa que dá ponto.
export const POINTS = {
  correct: 1, //  cada impostor que a pessoa circulou certo (quem não é impostor)
  escaped: 2, //  impostor que a roda não acusou
  stole: 2, //    impostor pego que acertou a palavra
};

// ---------- votação ----------

// Com N impostores, os N mais votados são os "acusados"; se houver empate bem na linha
// de corte, os empatados nessa linha não contam como acusados.
// Resultado: pegou todos ('caught'), só parte ('partial'), nenhum ('missed') ou empate ('tie').
export function tally(r) {
  const k = Math.max(1, r.impostors.length);
  if (Array.isArray(r.pointed)) return tallyPointed(r, k);
  const byTarget = new Map();
  for (const [voter, v] of Object.entries(r.votes || {})) {
    for (const target of asList(v)) {
      if (!byTarget.has(target)) byTarget.set(target, []);
      byTarget.get(target).push(voter);
    }
  }
  const rows = [...byTarget].map(([target, voters]) => ({ target, voters }))
    .sort((a, b) => b.voters.length - a.voters.length);
  if (!rows.length) return { rows, verdict: null, accused: [], caught: [] };
  let accused = rows.slice(0, k);
  if (rows.length > k && rows[k].voters.length === rows[k - 1].voters.length) {
    const cut = rows[k - 1].voters.length;
    accused = accused.filter((x) => x.voters.length > cut);
  }
  accused = accused.map((x) => x.target);
  const caught = accused.filter((id) => r.impostors.includes(id));
  let verdict;
  if (caught.length === r.impostors.length) verdict = 'caught';
  else if (caught.length) verdict = 'partial';
  else verdict = accused.length ? 'missed' : 'tie';
  return { rows, verdict, accused, caught };
}

// Modo de um celular com "apontar o dedo": a roda aponta junto e o celular só anota quem
// ficou acusado (até um nome por impostor). Ninguém apontado conta como empate.
function tallyPointed(r, k) {
  const accused = [...new Set(r.pointed)].slice(0, k);
  const rows = accused.map((target) => ({ target, voters: [], pointed: true }));
  const caught = accused.filter((id) => r.impostors.includes(id));
  let verdict;
  if (caught.length === r.impostors.length) verdict = 'caught';
  else if (caught.length) verdict = 'partial';
  else verdict = accused.length ? 'missed' : 'tie';
  return { rows, verdict, accused, caught };
}

// ---------- palpite do impostor ----------

// Sem acento, sem maiúscula, sem espaço nem pontuação.
export const normalize = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]/g, '');

// O palpite vale se for a mesma palavra, ignorando acento, maiúscula, espaço e plural simples.
export function guessMatches(guess, word) {
  const g = normalize(guess);
  const w = normalize(word);
  if (!g || !w) return false;
  if (g === w) return true;
  const sing = (x) => x.replace(/(es|s)$/, '');
  return sing(g) === sing(w);
}

// Vale a decisão de quem confere (anfitrião ou juiz); sem decisão, vale a conferência automática.
export function guessRight(r, id) {
  const g = r.guesses?.[id];
  if (!g) return false;
  return typeof r.rulings?.[id] === 'boolean' ? r.rulings[id] : !!g.ok;
}

// Quem pode chutar: os impostores acusados na votação; sem votação, todos os impostores.
export function guessersFor(r) {
  if (r.noVote) return [...r.impostors];
  return tally(r).caught;
}

// Resultado completo da rodada, com o palpite.
export function outcome(r) {
  const t = tally(r);
  const guessers = asList(r.guessers);
  const right = guessers.filter((id) => guessRight(r, id));
  return { ...t, guessers, right, stolen: right.length > 0 };
}

// Frase grande + frase pequena do resultado, do ponto de vista de quem está olhando.
// phase: 'guess' (palavra ainda escondida) ou 'reveal'.
export function verdictText(r, o, myId, nameOf, phase = 'reveal') {
  const imps = r.impostors;
  const k = imps.length;
  const multi = k > 1;
  const imIt = imps.includes(myId);
  const who = (ids) => joinNames(ids.map((id) => (id === myId ? 'você' : nameOf(id))));
  const pending = o.guessers.filter((id) => !r.guesses?.[id] && !r.guessed?.includes(id));
  const misses = o.guessers.filter((id) => !o.right.includes(id)).map((id) => {
    const g = r.guesses?.[id];
    const name = id === myId ? 'Você' : nameOf(id);
    return g ? `${name} chutou “${g.text}” e errou.` : `${name} não chutou.`;
  }).join(' ');

  if (phase === 'guess') {
    const gotMe = o.guessers.includes(myId);
    const tryLine = gotMe
      ? 'Ainda dá pra roubar a vitória: adivinhe a palavra.'
      : `Agora ${who(o.guessers)} ${o.guessers.length > 1 ? 'tentam' : 'tenta'} adivinhar a palavra.`;
    if (!o.verdict) return ['Hora do palpite', tryLine];
    if (gotMe) return ['Pegaram você!', tryLine];
    if (o.verdict === 'caught') return [multi ? 'A roda pegou os impostores!' : 'A roda acertou!', tryLine];
    if (imIt) return [r.similar ? 'Você escapou!' : 'Seu migué colou!', tryLine];
    return [`A roda pegou ${o.caught.length} de ${k} impostores.`, tryLine];
  }

  if (o.stolen) {
    const verb = o.right.length > 1 ? 'acertaram a palavra e roubaram' : 'acertou a palavra e roubou';
    if (o.right.includes(myId)) return ['Você acertou a palavra e roubou a vitória!', 'Ponto pro impostor.'];
    if (imIt) return [`${who(o.right)} ${verb} a vitória!`, 'Vitória dos impostores.'];
    return [`${who(o.right)} ${verb} a vitória!`, 'A roda pegou, mas não adiantou.'];
  }

  if (!o.verdict) {
    if (!o.guessers.length || pending.length === o.guessers.length) return null;
    return [multi ? 'Os impostores erraram a palavra.' : 'O impostor errou a palavra.', misses];
  }
  const gotMe = o.caught.includes(myId);
  if (o.verdict === 'caught') {
    if (gotMe) return ['Pegaram você!', misses];
    return [multi ? 'A roda pegou os impostores!' : 'A roda acertou!', misses];
  }
  if (o.verdict === 'partial') {
    const got = o.caught.length;
    const free = k - got;
    if (gotMe) return ['Pegaram você!', `${misses} ${free === 1 ? 'Mas um impostor escapou.' : `Mas ${free} impostores escaparam.`}`];
    if (imIt) return [r.similar ? 'Você escapou!' : 'Seu migué colou!', got === 1 ? 'Pegaram um impostor, mas não você.' : `Pegaram ${got} impostores, mas não você.`];
    return [`A roda pegou ${got} de ${k} impostores.`, `${misses} ${free === 1 ? 'Um escapou.' : `${free} escaparam.`}`];
  }
  if (o.verdict === 'missed') {
    // Na palavra parecida o impostor nem sabia que era: o migué dele não foi de propósito.
    if (imIt) return [r.similar ? 'Você enganou a roda!' : 'Seu migué colou!', 'A roda votou em quem não era. Ponto pro impostor.'];
    if (r.similar) return [multi ? 'Os impostores enganaram a roda!' : 'O impostor enganou a roda!', 'A roda votou em quem não era.'];
    return [multi ? 'Os impostores deram o migué!' : 'O impostor deu o migué na roda!', 'A roda votou em quem não era.'];
  }
  if (imIt) return ['Deu empate. Você escapou!', 'Ponto pro impostor.'];
  return ['Deu empate na votação.', multi ? 'Os impostores escaparam.' : 'O impostor escapou.'];
}

// ---------- placar ----------

// Pontos e estatísticas de uma rodada já revelada.
export function scoreRound(r) {
  const pts = {};
  const st = {};
  const add = (id, n, key, amount = 1) => {
    pts[id] = (pts[id] || 0) + n;
    st[id] ??= {};
    st[id][key] = (st[id][key] || 0) + amount;
  };
  const imps = r.impostors || [];
  const pointed = Array.isArray(r.pointed);
  const voted = (pointed || Object.keys(r.votes || {}).length > 0) && !r.noVote;
  const o = outcome(r);
  if (voted) {
    for (const [voter, v] of Object.entries(r.votes || {})) {
      if (imps.includes(voter)) continue;
      const hits = asList(v).filter((t) => imps.includes(t)).length;
      if (hits) add(voter, hits * POINTS.correct, 'detective', hits);
    }
    for (const id of imps) if (!o.accused.includes(id)) add(id, POINTS.escaped, 'escaped');
    for (const row of o.rows) {
      if (!imps.includes(row.target)) {
        st[row.target] ??= {};
        st[row.target].blamed = (st[row.target].blamed || 0) + (row.pointed ? 1 : row.voters.length);
      }
    }
  }
  for (const id of o.right) add(id, POINTS.stole, 'stole');
  return { pts, st };
}

// Soma as rodadas. Devolve o total e as estatísticas de cada pessoa, e os pontos da última rodada.
export function scoreboard(rounds) {
  const total = {};
  const stats = {};
  let last = {};
  for (const r of rounds) {
    const { pts, st } = scoreRound(r);
    for (const [id, n] of Object.entries(pts)) total[id] = (total[id] || 0) + n;
    for (const [id, s] of Object.entries(st)) {
      stats[id] ??= {};
      for (const [k, n] of Object.entries(s)) stats[id][k] = (stats[id][k] || 0) + n;
    }
    last = pts;
  }
  return { total, stats, last };
}

export const AWARDS = [
  { key: 'detective', title: 'Detetive', desc: (n) => `acertou ${n} ${n === 1 ? 'impostor' : 'impostores'} no voto` },
  { key: 'escaped', title: 'Mestre do disfarce', desc: (n) => `escapou ${n} ${n === 1 ? 'vez' : 'vezes'} sendo impostor` },
  { key: 'stole', title: 'Ladrão de vitória', desc: (n) => `adivinhou a palavra ${n} ${n === 1 ? 'vez' : 'vezes'} depois de pego` },
  { key: 'blamed', title: 'Bode expiatório', desc: (n) => `levou ${n} ${n === 1 ? 'voto' : 'votos'} sem ser impostor` },
];

// Prêmios da noite: quem lidera cada estatística (empate leva junto).
export function awards(stats) {
  const out = [];
  for (const a of AWARDS) {
    const best = Math.max(0, ...Object.values(stats).map((s) => s[a.key] || 0));
    if (!best) continue;
    const ids = Object.keys(stats).filter((id) => (stats[id][a.key] || 0) === best);
    out.push({ key: a.key, title: a.title, desc: a.desc(best), ids });
  }
  return out;
}
