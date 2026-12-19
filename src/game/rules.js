// Regras do jogo que não dependem da tela: contagem de votos, palpite do impostor,
// resultado da rodada, pontos do placar e prêmios. Tudo aqui é testável no Node.
import { t, joinList } from '../i18n/index.js';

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

// "Ana, Bia e Caio" no idioma da tela.
export const joinNames = (names) => joinList(names);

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
  // Plural tirando "s" (cakes → cake, capivaras → capivara) ou "es" (flores → flor, boxes → box).
  const forms = (x) => new Set([x, x.replace(/s$/, ''), x.replace(/es$/, '')]);
  const gs = forms(g);
  return [...forms(w)].some((x) => x && gs.has(x));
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
  const tl = tally(r);
  const guessers = asList(r.guessers);
  const right = guessers.filter((id) => guessRight(r, id));
  return { ...tl, guessers, right, stolen: right.length > 0 };
}

// Frase grande + frase pequena do resultado, do ponto de vista de quem está olhando.
// phase: 'guess' (palavra ainda escondida) ou 'reveal'.
export function verdictText(r, o, myId, nameOf, phase = 'reveal') {
  const imps = r.impostors;
  const k = imps.length;
  const multi = k > 1;
  const imIt = imps.includes(myId);
  const who = (ids) => joinNames(ids.map((id) => (id === myId ? t('você') : nameOf(id))));
  const pending = o.guessers.filter((id) => !r.guesses?.[id] && !r.guessed?.includes(id));
  const misses = o.guessers.filter((id) => !o.right.includes(id)).map((id) => {
    const g = r.guesses?.[id];
    const name = id === myId ? t('Você') : nameOf(id);
    return g ? t('{nome} chutou “{palpite}” e errou.', { nome: name, palpite: g.text }) : t('{nome} não chutou.', { nome: name });
  }).join(' ');

  if (phase === 'guess') {
    const gotMe = o.guessers.includes(myId);
    const tryLine = gotMe
      ? t('Ainda dá pra roubar a vitória: adivinhe a palavra.')
      : t(o.guessers.length > 1 ? 'Agora {nomes} tentam adivinhar a palavra.' : 'Agora {nomes} tenta adivinhar a palavra.', { nomes: who(o.guessers) });
    if (!o.verdict) return [t('Hora do palpite'), tryLine];
    if (gotMe) return [t('Pegaram você!'), tryLine];
    if (o.verdict === 'caught') return [t(multi ? 'A roda pegou os impostores!' : 'A roda acertou!'), tryLine];
    if (imIt) return [t(r.similar ? 'Você escapou!' : 'Seu migué colou!'), tryLine];
    return [t('A roda pegou {n} de {k} impostores.', { n: o.caught.length, k }), tryLine];
  }

  if (o.stolen) {
    const stole = t(o.right.length > 1 ? '{nomes} acertaram a palavra e roubaram a vitória!' : '{nomes} acertou a palavra e roubou a vitória!', { nomes: who(o.right) });
    if (o.right.includes(myId)) return [t('Você acertou a palavra e roubou a vitória!'), t('Ponto pro impostor.')];
    if (imIt) return [stole, t('Vitória dos impostores.')];
    return [stole, t('A roda pegou, mas não adiantou.')];
  }

  if (!o.verdict) {
    if (!o.guessers.length || pending.length === o.guessers.length) return null;
    return [t(multi ? 'Os impostores erraram a palavra.' : 'O impostor errou a palavra.'), misses];
  }
  const gotMe = o.caught.includes(myId);
  if (o.verdict === 'caught') {
    if (gotMe) return [t('Pegaram você!'), misses];
    return [t(multi ? 'A roda pegou os impostores!' : 'A roda acertou!'), misses];
  }
  if (o.verdict === 'partial') {
    const got = o.caught.length;
    const free = k - got;
    if (gotMe) return [t('Pegaram você!'), `${misses} ${free === 1 ? t('Mas um impostor escapou.') : t('Mas {n} impostores escaparam.', { n: free })}`];
    if (imIt) return [t(r.similar ? 'Você escapou!' : 'Seu migué colou!'), got === 1 ? t('Pegaram um impostor, mas não você.') : t('Pegaram {n} impostores, mas não você.', { n: got })];
    return [t('A roda pegou {n} de {k} impostores.', { n: got, k }), `${misses} ${free === 1 ? t('Um escapou.') : t('{n} escaparam.', { n: free })}`];
  }
  if (o.verdict === 'missed') {
    // Na palavra parecida o impostor nem sabia que era: o migué dele não foi de propósito.
    if (imIt) return [t(r.similar ? 'Você enganou a roda!' : 'Seu migué colou!'), t('A roda votou em quem não era. Ponto pro impostor.')];
    if (r.similar) return [t(multi ? 'Os impostores enganaram a roda!' : 'O impostor enganou a roda!'), t('A roda votou em quem não era.')];
    return [t(multi ? 'Os impostores deram o migué!' : 'O impostor deu o migué na roda!'), t('A roda votou em quem não era.')];
  }
  if (imIt) return [t('Deu empate. Você escapou!'), t('Ponto pro impostor.')];
  return [t('Deu empate na votação.'), t(multi ? 'Os impostores escaparam.' : 'O impostor escapou.')];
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
      const hits = asList(v).filter((x) => imps.includes(x)).length;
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
  { key: 'detective', title: () => t('Detetive'), desc: (n) => t(n === 1 ? 'acertou {n} impostor no voto' : 'acertou {n} impostores no voto', { n }) },
  { key: 'escaped', title: () => t('Mestre do disfarce'), desc: (n) => t(n === 1 ? 'escapou {n} vez sendo impostor' : 'escapou {n} vezes sendo impostor', { n }) },
  { key: 'stole', title: () => t('Ladrão de vitória'), desc: (n) => t(n === 1 ? 'adivinhou a palavra {n} vez depois de pego' : 'adivinhou a palavra {n} vezes depois de pego', { n }) },
  { key: 'blamed', title: () => t('Bode expiatório'), desc: (n) => t(n === 1 ? 'levou {n} voto sem ser impostor' : 'levou {n} votos sem ser impostor', { n }) },
];

// Título e frase de um prêmio no idioma de quem está olhando. O placar viaja do anfitrião
// com key e n; o title/desc que vêm junto ficam para versões antigas do app.
export function awardText(a) {
  const def = AWARDS.find((x) => x.key === a.key);
  if (!def || !Number.isInteger(a.n)) return { title: a.title, desc: a.desc };
  return { title: def.title(), desc: def.desc(a.n) };
}

// Prêmios da noite: quem lidera cada estatística (empate leva junto).
export function awards(stats) {
  const out = [];
  for (const a of AWARDS) {
    const best = Math.max(0, ...Object.values(stats).map((s) => s[a.key] || 0));
    if (!best) continue;
    const ids = Object.keys(stats).filter((id) => (stats[id][a.key] || 0) === best);
    out.push({ key: a.key, n: best, title: a.title(), desc: a.desc(best), ids });
  }
  return out;
}
