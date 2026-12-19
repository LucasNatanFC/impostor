// Testes das regras puras: contagem de votos, palpite, resultado, placar, prêmios e pares.
import {
  tally, guessMatches, outcome, verdictText, scoreRound, scoreboard, awards,
} from '../src/game/rules.js';
import { PAIRS, pairsFor } from '../src/game/pairs.js';
import { CATEGORIES, LEVELS } from '../src/game/words.js';
import { normalize } from '../src/game/rules.js';

let fails = 0;
const check = (cond, msg) => {
  if (cond) console.log(`  ✓ ${msg}`);
  else {
    fails++;
    console.log(`  ✗ ${msg}`);
  }
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const names = { a: 'Ana', b: 'Bia', c: 'Caio', d: 'Dani', e: 'Edu', P: 'Pedro', Q: 'Quênia', I: 'Ivo' };
const nameOf = (id) => names[id] ?? id;

console.log('\nContagem de votos');
check(tally({ impostors: ['I'], votes: { a: 'I', b: 'I', c: 'x' } }).verdict === 'caught', '1 impostor: roda acerta');
check(tally({ impostors: ['I'], votes: { a: 'x', b: 'x', I: 'a' } }).verdict === 'missed', '1 impostor: roda erra');
check(tally({ impostors: ['I'], votes: { a: 'I', b: 'x' } }).verdict === 'tie', '1 impostor: empate');
check(tally({ impostors: ['P', 'Q'], votes: { a: ['P', 'Q'], b: ['P', 'Q'], c: ['P', 'x'], P: ['a'], Q: ['c'] } }).verdict === 'caught', '2 impostores: pega os dois');
const part = tally({ impostors: ['P', 'Q'], votes: { a: ['P', 'x'], b: ['P', 'y'], c: ['P', 'x'], d: ['y'] } });
check(part.verdict === 'partial' && eq(part.accused, ['P']), '2 impostores: empate na linha de corte só acusa o primeiro');

console.log('\nApontar o dedo (modo de um celular)');
const pt = tally({ impostors: ['P', 'Q'], pointed: ['P', 'a'] });
check(pt.verdict === 'partial' && eq(pt.accused, ['P', 'a']), 'apontou um impostor e um inocente: pegou 1 de 2');
check(tally({ impostors: ['I'], pointed: [] }).verdict === 'tie', 'ninguém apontado é empate');
check(eq(tally({ impostors: ['I'], pointed: ['a', 'I'] }).accused, ['a']), 'com 1 impostor, só o primeiro apontado conta');
const ptScore = scoreRound({ impostors: ['I'], pointed: ['a'] });
check(ptScore.pts.I === 2 && ptScore.st.a.blamed === 1, 'inocente apontado: impostor ganha 2 e o inocente leva 1 "bode"');
check(!scoreRound({ impostors: ['I'], pointed: ['I'] }).pts.I, 'impostor apontado não ganha ponto por escapar');

console.log('\nPalpite do impostor');
check(guessMatches('pao de queijo', 'Pão de queijo'), 'aceita sem acento e minúsculo');
check(guessMatches('  Pão-de-Queijo ', 'Pão de queijo'), 'aceita hífen e espaços');
check(guessMatches('Capivaras', 'Capivara'), 'aceita plural simples');
check(guessMatches('Flores', 'Flor') && guessMatches('flor', 'Flores'), 'aceita plural com "es" nos dois sentidos');
check(guessMatches('cakes', 'Cake') && guessMatches('Bikes', 'Bike') && guessMatches('boxes', 'Box'), 'aceita plural em inglês, inclusive de palavra terminada em "e"');
check(!guessMatches('Carros', 'Carta') && !guessMatches('s', 'Carro'), 'plural não junta palavras diferentes');
check(!guessMatches('Busão', 'Ônibus'), 'sinônimo não passa sozinho (quem decide é o anfitrião ou juiz)');
check(!guessMatches('', 'Carro'), 'palpite vazio não vale');
const caughtR = { impostors: ['I'], votes: { a: 'I', b: 'I', c: 'I' }, guessers: ['I'], guesses: { I: { text: 'Busão', ok: false } } };
check(!outcome(caughtR).stolen, 'palpite errado não rouba');
check(outcome({ ...caughtR, rulings: { I: true } }).stolen, '"valeu" do anfitrião rouba a vitória');
check(outcome({ ...caughtR, guesses: { I: { text: 'Carro', ok: true } } }).stolen, 'palpite certo rouba a vitória');
check(!outcome({ ...caughtR, guesses: { I: { text: 'Carro', ok: true } }, rulings: { I: false } }).stolen, '"não valeu" desfaz o acerto automático');

console.log('\nFrases do resultado');
const vt = (r, me, phase) => verdictText(r, outcome(r), me, nameOf, phase)?.join(' / ');
check(vt({ ...caughtR, guesses: {}, guessed: [] }, 'a', 'guess') === 'A roda acertou! / Agora Ivo tenta adivinhar a palavra.', 'fase do palpite, pra roda');
check(vt({ ...caughtR, guesses: {} }, 'I', 'guess') === 'Pegaram você! / Ainda dá pra roubar a vitória: adivinhe a palavra.', 'fase do palpite, pro impostor');
check(vt(caughtR, 'a') === 'A roda acertou! / Ivo chutou “Busão” e errou.', 'revelação com palpite errado');
check(vt({ ...caughtR, rulings: { I: true } }, 'a') === 'Ivo acertou a palavra e roubou a vitória! / A roda pegou, mas não adiantou.', 'revelação com vitória roubada');
check(vt({ ...caughtR, rulings: { I: true } }, 'I') === 'Você acertou a palavra e roubou a vitória! / Ponto pro impostor.', 'vitória roubada, pro impostor');
check(vt({ impostors: ['I'], votes: {}, noVote: true, guessers: ['I'], guesses: {} }, 'a') === undefined, 'sem votar e sem palpite: sem frase');
const missedR = { impostors: ['I'], votes: { a: 'b', b: 'a', c: 'b' }, guessers: [], guesses: {} };
check(vt(missedR, 'a') === 'O impostor deu o migué na roda! / A roda votou em quem não era.', 'roda errou, pra roda: o impostor deu o migué');
check(vt(missedR, 'I') === 'Seu migué colou! / A roda votou em quem não era. Ponto pro impostor.', 'roda errou, pro impostor: o migué colou');
check(vt({ ...missedR, similar: true }, 'a') === 'O impostor enganou a roda! / A roda votou em quem não era.', 'palavra parecida, pra roda: sem migué, o impostor nem sabia');
check(vt({ ...missedR, similar: true }, 'I') === 'Você enganou a roda! / A roda votou em quem não era. Ponto pro impostor.', 'palavra parecida: o impostor nem sabia, sem "migué colou"');
const partR = { impostors: ['P', 'Q'], votes: { a: ['P', 'b'], b: ['P', 'a'], c: ['P', 'b'] }, guessers: ['P'], guesses: {} };
check(vt(partR, 'Q').startsWith('Seu migué colou! / '), 'pegou só parte, pro impostor que escapou: o migué colou');
check(vt({ ...partR, similar: true }, 'Q').startsWith('Você escapou! / '), 'pegou só parte na palavra parecida: continua "Você escapou!"');

console.log('\nPlacar');
const r1 = {
  impostors: ['I'], votes: { a: 'I', b: 'I', c: 'I', I: 'a' }, guessers: ['I'],
  guesses: { I: { text: 'Carro', ok: true } }, tips: { a: 'b', b: 'c', c: 'b', I: 'b' }, // rodada antiga com melhor dica: não conta mais
};
const s1 = scoreRound(r1);
check(eq(s1.pts, { a: 1, b: 1, c: 1, I: 2 }), `rodada com roubo: votos certos +1, roubo +2, melhor dica não pontua mais (${JSON.stringify(s1.pts)})`);
check(s1.st.a.blamed === 1, 'voto em inocente conta pro "bode expiatório"');
const r2 = { impostors: ['P', 'Q'], votes: { a: ['P', 'x'], b: ['P', 'x'], c: ['P', 'y'], P: ['x', 'y'], Q: ['x', 'a'] } };
check(eq(scoreRound(r2).pts, { a: 1, b: 1, c: 1, Q: 2 }), 'impostor que escapou ganha +2');
check(eq(scoreRound({ impostors: ['I'], votes: {}, noVote: true }).pts, {}), 'sem votação, ninguém ganha por voto');
const sb = scoreboard([r1, r2]);
check(sb.total.a === 2 && sb.total.b === 2 && sb.total.I === 2 && sb.total.Q === 2 && eq(sb.last, scoreRound(r2).pts), 'placar soma as rodadas');
const aw = awards(sb.stats);
check(!aw.some((x) => x.key === 'tip'), 'sem prêmio de melhor dica');
check(aw.find((x) => x.key === 'escaped')?.ids.join() === 'Q', 'prêmio de mestre do disfarce');
check(aw.find((x) => x.key === 'stole')?.ids.join() === 'I', 'prêmio de ladrão de vitória');
check(aw.find((x) => x.key === 'blamed')?.ids.join() === 'x', 'prêmio de bode expiatório (inocente mais votado)');

console.log('\nPares de palavras parecidas');
let total = 0;
for (const c of CATEGORIES) {
  const counts = [];
  for (const { id } of LEVELS) {
    const list = PAIRS[c.id]?.[id] || [];
    total += list.length;
    counts.push(`${id} ${list.length}`);
    if (list.length < 12) check(false, `${c.label} / ${id}: só ${list.length} pares (mínimo 12)`);
    const seen = new Set();
    for (const p of list) {
      if (p.length !== 2 || !p[0] || !p[1] || p.some((w) => w !== w.trim())) check(false, `${c.label} / ${id}: par mal escrito ${JSON.stringify(p)}`);
      if (normalize(p[0]) === normalize(p[1])) check(false, `${c.label} / ${id}: par com palavras iguais ${p.join(' / ')}`);
      const k = p.map(normalize).sort().join('|');
      if (seen.has(k)) check(false, `${c.label} / ${id}: par repetido ${p.join(' / ')}`);
      seen.add(k);
    }
  }
  console.log(`  ${c.label}: ${counts.join(', ')}`);
}
check(pairsFor('tudo', 'facil').length > 100, `"Tudo" junta os pares de todos os temas (${pairsFor('tudo', 'facil').length} no fácil)`);
check(total >= 9 * 4 * 12, `${total} pares no total`);

console.log(fails ? `\n${fails} falha(s).` : '\nTudo certo.');
process.exit(fails ? 1 : 0);
