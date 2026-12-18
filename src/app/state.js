// Estado do jogo (S), serviços (métricas, Firebase, loja) e variáveis da conexão.
import { randomId } from '../services/net.js';
import { CATEGORIES } from '../game/words.js';
import { asList, outcome } from '../game/rules.js';
import { isNative, platform } from '../services/native.js';
import { createMetrics } from '../services/metrics.js';
import { createMonetize, createGuestAdTracker } from '../services/monetize.js';
import { createFirebase } from '../services/firebase.js';
import { SUPABASE, APP_VERSION } from '../services/config.js';
import { AGE_KEY, store, testBroker } from './core.js';
import { schedulePublish } from './host.js';
import { render, renderBanner, toast } from './render.js';
import { t } from '../i18n/index.js';

// Eventos de uso e configuração remota. Nos testes com broker local fica desligado.
const metrics = createMetrics({
  url: testBroker ? '' : SUPABASE.url,
  key: testBroker ? '' : SUPABASE.key,
  platform: platform(),
  version: APP_VERSION,
  // Menos de 13 anos (resposta do app): estatísticas de uso não saem do celular.
  blocked: () => store.get(AGE_KEY) === 'menos13',
});
const track = (event, props) => { try { metrics.track(event, props); } catch { /* nunca trava o jogo */ } };

// Firebase (Crashlytics e Analytics): só no app Android. Erros de JavaScript viram relatório "não fatal".
const firebase = createFirebase({
  plugins: () => globalThis.Capacitor?.Plugins || {},
  native: () => isNative() && platform() === 'android',
  statsOn: metrics.isOn(),
});
firebase.watchErrors();
const syncFirebase = () => { try { firebase.sync({ age: store.get(AGE_KEY), statsOn: metrics.isOn() }); } catch { /* nunca trava o jogo */ } };
syncFirebase(); // já na abertura: quem desligou as estatísticas não manda nada, nem antes da pergunta de idade

// Anúncios e compra única: só no app nativo (no site e nos testes não faz nada).
const money = createMonetize({
  plugins: () => globalThis.Capacitor?.Plugins || {},
  // Só Android na v1: o iPhone ainda não tem o ID do AdMob nem a chave da loja configurados.
  native: () => isNative() && platform() === 'android',
  getConfig: () => S.config,
  track,
  age: () => store.get(AGE_KEY),
  // A loja avisou sozinha que a compra mudou (Pix compensou, reembolso): atualiza a tela e a sala.
  onPremium: (on) => {
    if (on) toast(t('Pronto! O Migué Completo está ativo neste celular.'));
    if (S.mode === 'host') schedulePublish();
    render();
  },
  // Altura do banner (fica por cima da página, embaixo): a página e a barra de botões sobem esse tanto.
  onBanner: (h) => document.documentElement.style.setProperty('--ad-banner', `${Math.round(h) || 0}px`),
});

// Palavras de bebida (dentro do tema Festa): só no app Android, pra quem a Google Play informa ter 18 anos
// ou mais e que também respondeu 18 ou mais na nossa pergunta. Sem resposta da Play, ou com erro, ficam de fora.
// Numa sala com QR, todos que estão na sala também precisam estar no app com 18+ pela Play: quem entra pelo
// site (sem idade da Play) faz a sala inteira jogar o Festa sem bebida. No navegador nunca aparecem.

const adultOk = () => isNative() && platform() === 'android' && rt.playAdult && store.get(AGE_KEY) === '18mais';
const roomAdult = (H) => adultOk() && H.players.every((p) => p.id === H.id || p.adult === true);
const drinkOk = () => (S.mode === 'host' ? !!S.host && roomAdult(S.host) : S.mode === 'local' ? adultOk() : false);
// Temas na tela: as listas +18 nunca aparecem como tema (entram dentro do Festa).
const shownCats = () => CATEGORIES.filter((c) => !c.adult);
// Temas que o "Tudo" pode sortear: sempre uma lista, pra o tema +18 só entrar quando a idade deixa.
const allowedCats = () => {
  const ids = [...shownCats().map((c) => c.id), ...(drinkOk() ? CATEGORIES.filter((c) => c.adult).map((c) => c.id) : [])];
  return money.allowedCats(ids) ?? ids;
};

const S = {
  // Configuração nova (preço, promoção, o que é grátis) redesenha a tela na hora.
  config: metrics.config((cfg) => { S.config = cfg; render(); }),
  mode: 'home', //       'home' | 'host' | 'player'
  hostView: 'lobby', //  anfitrião: 'lobby' (QR e ajustes) | 'round'
  conn: 'offline', //    'connecting' | 'online' | 'offline'
  host: null, //         sessão do anfitrião (fica salva no aparelho)
  invite: null, //       convite aberto pelo jogador
  me: null, //           identidade do jogador nesta sala (fica salva)
  view: null, //         último estado da sala recebido do anfitrião
  card: null, //         carta do jogador na rodada atual
  hostOnline: true,
  hostAwaySince: 0, //  jogador: quando o anfitrião sumiu (0 = está na sala)
  invalid: false,
  local: null, //        num celular só: a partida (fica salva no aparelho)
  localView: 'setup', // num celular só: 'setup' (roda e opções) | 'game'
  localReady: false, //  a pessoa da vez já confirmou que está com o celular
  localPick: [], //      nomes marcados na votação de quem está com o celular
  ageAsk: false, //      primeira abertura do app: pergunta a faixa de idade antes de tudo
  searchSlow: false, //  convite aberto e a sala não respondeu em ROOM_SEARCH_MS
};

const shared = new Map(); // anfitrião: id do jogador -> { pub, key }

const guestAds = createGuestAdTracker();
const BREAK_MIN_MS = 8000; // intervalo mínimo de anúncio antes da rodada (o dos convidados pode durar mais que o do anfitrião)
const BREAK_MAX_MS = 35_000; // no máximo isso esperando o anúncio de um convidado fechar
const brkGuests = new Map(); // anfitrião: convidado -> número do intervalo em que o anúncio dele está aberto

const cid = randomId(6); // id desta aba (separa avisos de queda antigos dos novos)

const setConn = (status) => {
  S.conn = status;
  renderBanner();
};

// ---------- eventos da rodada (métricas) ----------

// Só números e escolhas do jogo, nunca nomes nem a palavra.
function roundProps(mode, players, st = {}) {
  return {
    mode, players, theme: st.cat, level: st.level, impostors: st.impostors,
    similar: !!st.similar, hint: !!st.hint, timer: st.timer || 0, ...(st.vote ? { vote: st.vote } : {}), ...(st.judge ? { judge: true } : {}),
  };
}
function trackEnd(mode, r) {
  try {
    const o = outcome(r);
    track('round_end', { mode, result: o.stolen ? 'stolen' : o.verdict || 'none', players: asList(r.participants).length });
  } catch { /* rodada antiga sem os campos */ }
}
// Variáveis da sessão que mais de um módulo troca (conexão, chaves, timers).
export const rt = {
  playAdult: false,
  net: null, //       transporte da sala (transport.js)
  roomKey: null, //   chave AES da sala
  session: null, //   id desta conexão do anfitrião
  hostKey: null, //   jogador: chave compartilhada com o anfitrião
  hostPubSeen: null,
  pendingCard: null,
  lastHello: 0,
};

export {
  BREAK_MAX_MS, BREAK_MIN_MS, S, adultOk, allowedCats, brkGuests, cid, guestAds, metrics, money,
  roundProps, setConn, shared, shownCats, syncFirebase, track, trackEnd,
};
