// Testes do modo de um celular (local.js): uma partida inteira do começo ao fim, sem rede.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  newGame, addPlayer, removePlayer, movePlayer, setSetting, canStart, busy, startRound, cardFor, holder,
  cardSeen, startTimer, timeLeft, openVoting, castVote, point, skipVoting, takeGuess, showWord, rule,
  scoreTable, resetScore, maxImpFor, LOCAL_MAX,
} from '../local.js';
import { outcome, tally } from '../rules.js';
import { deviceMemo } from '../draw.js';
import { poolFor } from '../words.js';

let fails = 0;
const check = (cond, msg) => {
  if (cond) console.log(`  ✓ ${msg}`);
  else {
    fails++;
    console.log(`  ✗ ${msg}`);
  }
};

// Sorteio previsível pros testes.
const seeded = (seed = 7) => {
  let x = seed;
  return (max) => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x % max;
  };
};
const idOf = (G, name) => G.players.find((p) => p.name === name).id;
const passAll = (r) => {
  while (r.phase === 'pass') cardSeen(r);
};

console.log('\nRoda e opções');
{
  const G = newGame(['Ana', 'Bia']);
  check(!canStart(G), 'com 2 pessoas não começa');
  check(addPlayer(G, '  caio  ') === null && G.players[2].name === 'caio', 'nome entra sem os espaços sobrando');
  check(addPlayer(G, 'ANA') === 'duplicate', 'não aceita nome repetido (maiúscula não conta)');
  check(addPlayer(G, '   ') === 'empty', 'não aceita nome vazio');
  check(canStart(G), 'com 3 pessoas começa');
  const colors = new Set(G.players.map((p) => p.c));
  check(colors.size === 3, 'cada pessoa ganha uma cor diferente');
  for (let i = 0; G.players.length < LOCAL_MAX; i++) addPlayer(G, `Pessoa ${i}`);
  check(addPlayer(G, 'Mais uma') === 'full', `para em ${LOCAL_MAX} pessoas`);
  check(maxImpFor(G) === 3, 'com 20 pessoas dá pra ter 3 impostores');
  setSetting(G, 'impostors', 3);
  while (G.players.length > 5) removePlayer(G, G.players.at(-1).id);
  check(G.settings.impostors === 1, 'tirando gente, o número de impostores volta pro máximo possível');
  const first = G.players[0].id;
  check(movePlayer(G, first, 1) && G.players[1].id === first, 'dá pra mudar a ordem da roda');
  check(!movePlayer(G, G.players[0].id, -1), 'não move pra fora da lista');
  setSetting(G, 'timer', 45);
  check(G.settings.timer === 0, 'cronômetro só aceita os tempos da lista');
  setSetting(G, 'timer', 120);
  check(G.settings.timer === 120, 'cronômetro de 2 minutos');
  setSetting(G, 'vote', 'qualquer');
  check(G.settings.vote === 'phone', 'modo de voto desconhecido volta pro voto no celular');
  setSetting(G, 'cat', 'nao-existe');
  check(G.settings.cat === 'tudo', 'tema desconhecido vira "Tudo"');
}

console.log('\nPartida com voto no celular, do começo ao fim');
{
  const rand = seeded(3);
  const G = newGame(['Ana', 'Bia', 'Caio', 'Dani'], { timer: 60 });
  const r = startRound(G, rand);
  check(r && r.n === 1 && r.phase === 'pass', 'começa passando o celular');
  check(busy(G) && addPlayer(G, 'Edu') === 'playing', 'no meio da rodada não entra gente nova');
  check(!removePlayer(G, G.players[0].id), 'no meio da rodada não sai ninguém');
  check(r.impostors.length === 1, '4 pessoas: 1 impostor');
  const order = [];
  while (r.phase === 'pass') {
    const id = holder(r);
    order.push(id);
    const card = cardFor(r, id);
    if (r.impostors.includes(id)) check(card.role === 'impostor' && !card.word, `${G.names[id]} vê que é o impostor, sem a palavra`);
    else check(card.role === 'civil' && card.word === r.word, `${G.names[id]} vê a palavra`);
    cardSeen(r);
  }
  check(JSON.stringify(order) === JSON.stringify(r.participants), 'o celular passa na ordem da roda');
  check(r.phase === 'playing', 'depois que todo mundo viu, a rodada começa');
  check(r.hint, 'com a dica ligada, o impostor fica sabendo o tema');
  check(startTimer(r, 1000) && timeLeft(r, 31000) === 30 && timeLeft(r, 99000) === 0, 'cronômetro conta 60 segundos');

  check(openVoting(r) && r.phase === 'voting', 'abre a votação');
  const imp = r.impostors[0];
  const civ = r.participants.filter((id) => id !== imp);
  const first = holder(r);
  check(!castVote(r, first, [first]), 'não dá pra votar em si mesmo');
  const other = r.participants.find((id) => id !== first);
  check(!castVote(r, other, [first]), 'só vota quem está com o celular');
  check(!castVote(r, first, [civ[0], civ[1]]), 'com 1 impostor, só 1 nome');
  for (const id of [...r.participants]) {
    const target = id === imp ? civ[0] : imp;
    check(castVote(r, id, [target]), `${G.names[id]} vota escondido`);
  }
  check(r.phase === 'guess' && r.guessers[0] === imp, 'a roda pegou o impostor: ele chuta a palavra');
  check(holder(r) === imp, 'o celular vai pro impostor pego');
  check(!takeGuess(r, civ[0], 'qualquer'), 'quem não é impostor não chuta');
  check(takeGuess(r, imp, r.word.toLowerCase()) && r.phase === 'reveal', 'palpite certo (minúsculo) e a palavra aparece');
  const o = outcome(r);
  check(o.verdict === 'caught' && o.stolen, 'pegou, mas o impostor roubou a vitória');
  const s = scoreTable(G);
  const pts = Object.fromEntries(s.rows.map((x) => [x.id, x.pts]));
  check(pts[imp] === 2, 'impostor ganha 2 por acertar a palavra');
  check(civ.every((id) => pts[id] >= 1), 'cada um que votou certo ganha 1');
  check(civ.every((id) => pts[id] === 1), 'ninguém ganha ponto extra (a melhor dica saiu do jogo)');
  check(rule(r, imp, false) && !outcome(r).stolen, 'a roda pode dizer que o palpite não valeu');

  // Guarda e volta (o jogo fica salvo no aparelho).
  const G2 = JSON.parse(JSON.stringify(G));
  const r2 = startRound(G2, rand);
  check(r2.n === 2 && G2.history.length === 1, 'a rodada revelada vai pro histórico');
  check(r2.word !== r.word, 'a palavra não se repete na rodada seguinte');
  passAll(r2);
  check(skipVoting(r2) && r2.noVote && r2.phase === 'guess', 'revelar sem votar: o impostor pode chutar');
  check(showWord(r2) && r2.phase === 'reveal', 'dá pra pular o palpite');
  check(scoreTable(G2).rounds === 2, 'placar soma as duas rodadas');
  resetScore(G2);
  check(scoreTable(G2) === null, 'zerar o placar');
}

console.log('\nApontar o dedo');
{
  const rand = seeded(11);
  const G = newGame(['Ana', 'Bia', 'Caio', 'Dani', 'Edu', 'Fábio'], { vote: 'point', impostors: 2 });
  const r = startRound(G, rand);
  check(r.impostors.length === 2, '6 pessoas: 2 impostores');
  passAll(r);
  openVoting(r);
  check(r.phase === 'pointing', 'abre o "apontar o dedo"');
  const civ = r.participants.filter((id) => !r.impostors.includes(id));
  check(!point(r, civ.slice(0, 3)), 'com 2 impostores, aponta no máximo 2');
  check(point(r, [civ[0], r.impostors[0]]), 'a roda aponta um inocente e um impostor');
  check(tally(r).verdict === 'partial', 'pegou 1 de 2');
  check(r.phase === 'guess' && r.guessers.length === 1, 'só o impostor pego chuta');
  takeGuess(r, r.guessers[0], 'palavra errada');
  check(r.phase === 'reveal' && !outcome(r).stolen, 'palpite errado não rouba');
  const s = scoreTable(G);
  const pts = Object.fromEntries(s.rows.map((x) => [x.id, x.pts]));
  check(pts[r.impostors[1]] === 2, 'o impostor que escapou ganha 2');
  check(pts[r.impostors[0]] === 0, 'o impostor pego que errou não ganha');
  check(s.awards.some((a) => a.title === 'Bode expiatório' && a.names.includes(G.names[civ[0]])), 'inocente apontado leva o "Bode expiatório"');

  const r2 = startRound(G, rand);
  passAll(r2);
  openVoting(r2);
  check(point(r2, []) && tally(r2).verdict === 'tie' && r2.phase === 'reveal', 'ninguém apontado: empate, os impostores escapam');
  const pts2 = Object.fromEntries(scoreTable(G).rows.map((x) => [x.id, x.pts]));
  check(r2.impostors.every((id) => pts2[id] >= 2), 'no empate, cada impostor ganha 2');
}

console.log('\nPalavra parecida');
{
  const G = newGame(['Ana', 'Bia', 'Caio', 'Dani'], { similar: true });
  const r = startRound(G, seeded(5));
  const imp = r.impostors[0];
  const civ = r.participants.find((id) => id !== imp);
  check(r.similar && r.impWord && r.impWord !== r.word, 'sorteia um par de palavras parecidas');
  check(cardFor(r, imp).role === 'civil' && cardFor(r, imp).word === r.impWord, 'o impostor recebe a palavra parecida e não sabe que é o impostor');
  check(cardFor(r, civ).word === r.word, 'os outros recebem a palavra da roda');
  check(r.hint === null, 'sem dica de tema com palavra parecida');
  const seen = new Set();
  let repeated = false;
  for (let i = 0; i < 25; i++) {
    const x = G.round;
    passAll(x);
    skipVoting(x);
    showWord(x);
    const nx = startRound(G, seeded(100 + i));
    if (seen.has(nx.word + nx.impWord)) repeated = true;
    seen.add(nx.word + nx.impWord);
  }
  check(!repeated, 'pares não se repetem em 25 rodadas');
}

console.log('\nPalavras sem repetir entre partidas (memória do celular)');
{
  const disk = new Map();
  const memo = () => deviceMemo((k) => (disk.has(k) ? JSON.parse(disk.get(k)) : null), (k, v) => disk.set(k, JSON.stringify(v)));
  const pool = poolFor('animais', 'facil').map((w) => w.word);
  const seen = [];
  const rand = seeded(3);
  // Várias partidas novas (cada uma começa com used vazio), lendo a memória de novo a cada uma.
  while (seen.length < pool.length) {
    const G = newGame(['Ana', 'Bia', 'Caio'], { cat: 'animais', level: 'facil' });
    const m = memo();
    for (let i = 0; i < 3 && seen.length < pool.length; i++) {
      seen.push(startRound(G, rand, null, m).word);
      G.round.phase = 'reveal'; // rodada encerrada, pra próxima poder começar
    }
  }
  check(new Set(seen).size === pool.length, `${pool.length} rodadas em partidas diferentes sem repetir palavra`);
  const G = newGame(['Ana', 'Bia', 'Caio'], { cat: 'animais', level: 'facil' });
  const next = startRound(G, rand, null, memo()).word;
  check(pool.includes(next), 'quando acabam, recomeça com as do tema');
  const after = JSON.parse(disk.get('migue:usadas'));
  check(after.filter((k) => k.startsWith('facil|')).length === 1, 'ao recomeçar, a memória do tema e nível zera (fica só a que acabou de sair)');
  const G2 = newGame(['Ana', 'Bia', 'Caio'], { cats: ['comida', 'objetos'], level: 'facil', similar: true });
  const r2 = startRound(G2, rand, null, memo());
  check(['comida', 'objetos'].includes(r2.cat) && r2.impWord, 'palavra parecida com vários temas sai de um deles');
  check(JSON.parse(disk.get('migue:usadas')).some((k) => k.startsWith('p|facil|')), 'par sorteado também fica na memória');
  const big = deviceMemo(() => null, () => {}, 'x', 3);
  for (const k of ['a', 'b', 'c', 'd']) big.add(k);
  check(!big.has('a') && big.has('d'), 'memória tem limite: a mais antiga sai');
}

{
  const G = newGame([], { cats: ['comida', 'animais'] });
  check(G.settings.cat === 'tudo' && G.settings.cats.join() === 'comida,animais', 'partida nova guarda vários temas (cat fica "tudo" pra versão antiga)');
  setSetting(G, 'cats', ['festa18', 'comida']);
  check(G.settings.cat === 'tudo' && G.settings.cats?.join() === 'festa,comida', 'id antigo do Festa +18 vira Festa na escolha');
  setSetting(G, 'cats', 'tudo');
  check(G.settings.cat === 'tudo' && !G.settings.cats, 'volta pra todos os temas');
}

console.log('\nFunciona sem internet');
{
  // Nada do que o modo de um celular carrega pode depender da conexão.
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const seen = new Set();
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const src = readFileSync(join(root, file), 'utf8');
    for (const m of src.matchAll(/^\s*(?:import|export)[^'"]*from\s+['"]\.\/([^'"]+)['"]/gm)) walk(m[1]);
  };
  walk('local.js');
  const bad = [...seen].filter((f) => /net\.js|transport|vendor\/|config\.js/.test(f));
  check(!bad.length, `local.js só usa ${[...seen].sort().join(', ')}`);
}

console.log(fails ? `\n${fails} falha(s).` : '\nTudo certo.');
process.exit(fails ? 1 : 0);
