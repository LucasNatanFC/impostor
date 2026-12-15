// Anúncios (AdMob) e compra única "Migué Completo" (RevenueCat), só no app nativo.
// No navegador nada daqui aparece: sem anúncio, sem compra e sem limite.
//
// Regras da v1 (skill de monetização):
// - intersticial só no celular de quem conduz o jogo, entre partidas, nunca nas primeiras
//   (app_config.ad_interstitial: skip_first_rounds e every_n_rounds);
// - vídeo com prêmio só quando a pessoa escolhe, para liberar nesta sessão a sala QR completa
//   ou um tema, nível ou modo do Migué Completo;
// - banner só nas telas de configuração (sala e num celular só), nunca na carta, na votação ou no resultado;
// - a compra tira os anúncios e libera tudo, para sempre neste aparelho/conta da loja.
// Oferta (decisão do Lucas, 13/12/2026): "sem anúncios + brinde" a R$ 19,90, com promoção a R$ 9,90
// só dentro de uma janela com data de fim (app_config.offer.promo_until). Fora dela, preço cheio.
// Nada aqui pode travar o jogo: se o anúncio ou a loja falham, a partida segue.

import { MONETIZE } from './config.js';

const PREMIUM_KEY = 'impostor:completo';
const PRICES_KEY = 'impostor:precos'; // último preço que a loja deu, por produto (moeda da conta)

// Faixa de idade da primeira abertura: 'menos13' | '13a17' | '18mais' (null = ainda não respondeu).
// Quem não respondeu ou tem menos de 18 recebe só anúncio não personalizado, marcado como menor de idade
// (ECA Digital e regras do Google para menores). Com menos de 13, também como público infantil.
export function adAudience(age) {
  const adult = age === '18mais';
  const child = age === 'menos13';
  return {
    npa: !adult,
    tagForUnderAgeOfConsent: !adult,
    tagForChildDirectedTreatment: child,
    maxAdContentRating: adult ? undefined : child ? 'General' : 'Teen',
  };
}

// Antes de começar a rodada `next` (1, 2, 3...) desta sessão: mostra o intersticial?
// Com skip 2 e every 2: a 1ª e a 2ª partidas ficam livres, e o anúncio aparece
// antes da 3ª, da 5ª, da 7ª. A configuração remota pode espaçar mais, nunca menos:
// pelo menos 2 partidas livres no começo e no máximo 1 anúncio a cada 2 partidas.
export const MIN_FREE_ROUNDS = 2;
export const MIN_EVERY = 2;
export function shouldShowInterstitial(next, cfg, premium = false) {
  if (premium || !Number.isInteger(next)) return false;
  const skip = Math.max(MIN_FREE_ROUNDS, Number(cfg?.ad_interstitial?.skip_first_rounds) || 0);
  const every = Math.max(MIN_EVERY, Number(cfg?.ad_interstitial?.every_n_rounds) || 0);
  if (next <= skip) return false;
  return (next - skip - 1) % every === 0;
}

// Sala QR com mais gente que o limite grátis precisa da compra ou de um vídeo nesta sessão.
export function qrNeedsUnlock(players, cfg, premium = false, unlocked = false) {
  if (premium || unlocked) return false;
  const max = cfg?.qr_free_max_players ?? 5;
  return players > max;
}

// Preço em reais escrito como na loja.
export const brl = (v) => `R$ ${Number(v).toFixed(2).replace('.', ',')}`;

// Celular configurado pro Brasil (idioma com região BR, como pt-BR).
export const inBrazil = () => {
  try { return /-BR$/i.test(globalThis.navigator?.language || ''); } catch { return false; }
};

// Preço mostrado na tela: o da loja quando chega, na moeda do país da conta (R$, €...).
// Sem resposta da loja (sem internet ou loja lenta), o valor em reais da configuração só aparece
// em celular do Brasil. Fora daqui (Portugal e outros), fica sem número em vez de mostrar R$ errado:
// a tela de pagamento da Play mostra o preço certo antes de cobrar.
export function priceText(storePrice, value, br = inBrazil()) {
  return storePrice || (br ? brl(value) : '');
}

// Oferta do Migué Completo (app_config.offer, com estes valores se faltar):
//   full_brl 19.9 (preço cheio), promo_brl 9.9, promo_until "AAAA-MM-DD" (último dia da promoção,
//   no horário de Brasília), promo_kind 'launch' | 'sale', promo_label.
// Sem promo_until válido, com a data passada ou a mais de PROMO_MAX_DAYS dias, vale o preço cheio.
// A promoção nunca é maior que o preço cheio e sempre tem data de fim (CDC: "de/por" sem fim é
// propaganda enganosa). No lançamento ('launch') o preço cheio ainda não foi cobrado, então a tela
// não risca: diz "preço de lançamento até X, depois R$ 19,90". Promoções depois ('sale') riscam.
export const OFFER_DEFAULT = { full_brl: 19.9, promo_brl: 9.9, promo_until: null, promo_kind: 'launch', promo_label: '' };
export const PROMO_MAX_DAYS = 45;
const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
export function offerState(cfg, now = Date.now()) {
  const o = { ...OFFER_DEFAULT, ...(cfg?.offer && typeof cfg.offer === 'object' ? cfg.offer : {}) };
  const full = num(o.full_brl, OFFER_DEFAULT.full_brl);
  const promoBrl = num(o.promo_brl, OFFER_DEFAULT.promo_brl);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(o.promo_until || ''));
  const [y, mo, d] = m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [];
  const day = m ? new Date(Date.UTC(y, mo - 1, d)) : null;
  const real = !!day && day.getUTCFullYear() === y && day.getUTCMonth() === mo - 1 && day.getUTCDate() === d;
  // Fim do dia em Brasília (UTC-3, sem horário de verão desde 2019) = 03:00 UTC do dia seguinte.
  const end = real ? Date.UTC(y, mo - 1, d + 1, 3) : NaN;
  const promo = Number.isFinite(end) && now < end && end - now <= (PROMO_MAX_DAYS + 1) * 86400e3 && promoBrl < full;
  const kind = o.promo_kind === 'sale' ? 'sale' : 'launch';
  const thisYear = new Date(now - 3 * 3600e3).getUTCFullYear();
  return {
    promo,
    kind,
    fullBrl: full,
    promoBrl,
    until: promo ? `${m[3]}/${m[2]}${y !== thisYear ? `/${y}` : ''}` : null,
    label: String(o.promo_label || (kind === 'launch' ? 'Preço de lançamento' : 'Promoção')).slice(0, 40),
  };
}

// O que fica no grátis (app_config.free_tier, com estes valores se faltar). O resto é do Migué Completo.
// "Todos os temas" nunca tranca: no grátis, ele sorteia só entre os temas liberados.
export const FREE_DEFAULT = {
  cats: ['comida', 'lugares', 'animais', 'objetos', 'festa'],
  levels: ['facil', 'medio'],
  locked_modes: ['similar', 'judge'],
};
const list = (v, d) => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? v : d);
// Convidado que entrou pelo app: o anúncio aparece no intervalo de anúncio do anfitrião
// (brk no estado = número da rodada que vai começar), uma vez por intervalo, se ele jogou ao vivo
// a rodada anterior (viu a rodada antes da revelação) e o anfitrião disse que a sala tem anúncio
// (ads: true, mandado só por anfitrião no app sem o Completo). Ao reconectar direto na revelação,
// ou numa sala encerrada, nada. Também conta as revelações que o convidado viu, pro convite do app.
export function createGuestAdTracker() {
  let live = new Set();
  let done = new Set();
  const reveals = new Set();
  return {
    reset() { live = new Set(); done = new Set(); reveals.clear(); },
    // Devolve o número da rodada do intervalo quando é hora do anúncio; senão null.
    onState(st, meId) {
      const r = st?.round;
      if (!r || !Number.isInteger(r.n) || st.closed || !meId) return null;
      if (st.kicked?.includes(meId) || !r.participants?.includes(meId)) return null;
      if (r.phase !== 'reveal') { live.add(r.n); return null; }
      reveals.add(r.n);
      const b = st.brk;
      if (st.ads !== true || !Number.isInteger(b) || b !== r.n + 1) return null;
      if (!live.has(r.n) || done.has(b)) return null;
      done.add(b);
      return b;
    },
    reveals: () => reveals.size,
    // Rodadas que o convidado jogou ao vivo nesta sala (as primeiras ficam sem anúncio).
    played: () => live.size,
  };
}

export function freeTier(cfg) {
  const f = cfg?.free_tier && typeof cfg.free_tier === 'object' ? cfg.free_tier : {};
  return {
    cats: list(f.cats, FREE_DEFAULT.cats),
    levels: list(f.levels, FREE_DEFAULT.levels),
    locked_modes: list(f.locked_modes, FREE_DEFAULT.locked_modes),
  };
}

// Tema da semana: um tema do Completo fica grátis por semana, em rodízio, igual em todos os celulares.
// A semana começa na segunda à meia-noite de Brasília (UTC-3, sem horário de verão desde 2019).
// `ids`: temas da tela, na ordem do rodízio. app_config.weekly_free = false desliga; um id fixa o tema.
const WEEK_MS = 7 * 86400000;
const BRT_MS = 3 * 3600000;
export const weekNumber = (now = Date.now()) => Math.floor((now - BRT_MS + 3 * 86400000) / WEEK_MS);
export function weeklyCat(ids, cfg, now = Date.now()) {
  const w = cfg?.weekly_free;
  if (w === false) return null;
  const paid = ids.filter((id) => id !== 'tudo' && !freeTier(cfg).cats.includes(id));
  if (typeof w === 'string' && paid.includes(w)) return w;
  return paid.length ? paid[((weekNumber(now) % paid.length) + paid.length) % paid.length] : null;
}
// Fim da semana do tema (segunda que vem, 0h de Brasília), pra mostrar "até domingo".
export const weekEnds = (now = Date.now()) => (weekNumber(now) + 1) * WEEK_MS - 3 * 86400000 + BRT_MS;

// kind: 'cat' (tema), 'level' (dificuldade) ou 'mode' ('similar', 'judge'). Sem compra e sem vídeo, tranca?
// `weekly`: id do tema da semana (grátis por enquanto).
export function isLocked(kind, id, cfg, premium = false, unlocked = new Set(), weekly = null) {
  if (premium || unlocked.has(`${kind}:${id}`)) return false;
  if (kind === 'cat' && weekly && id === weekly) return false;
  const f = freeTier(cfg);
  if (kind === 'cat') return id !== 'tudo' && !f.cats.includes(id);
  if (kind === 'level') return !f.levels.includes(id);
  if (kind === 'mode') return f.locked_modes.includes(id);
  return false;
}

const safeStorage = () => {
  try { return globalThis.localStorage; } catch { return null; }
};

// Sem internet: o celular diz que está desconectado, ou o AdMob devolveu erro de rede (código 2).
// "Sem vídeo agora" (código 3) e o resto não são falta de internet.
const isOffline = (e) => globalThis.navigator?.onLine === false || String(e?.code ?? '') === '2';

// Vídeo fechado antes do fim (AdMob) e compra desistida ou já feita (RevenueCat: códigos 1 e 6).
const adCancelled = (e) => e?.code === 'REWARDED_AD_CANCELLED';
const buyCancelled = (e) => e?.userCancelled === true || e?.data?.userCancelled === true || String(e?.code) === '1';
const alreadyOwned = (e) => String(e?.code) === '6';
// Pagamento pendente (boleto, Pix ou cartão em análise na Play): RevenueCat código 20.
const paymentPending = (e) => String(e?.code) === '20' || e?.data?.code === 20 || /PAYMENT_PENDING/i.test(String(e?.code || e?.message || ''));

// A faixa de idade `now` é mais restrita que a usada no initialize (`base`)?
function stricterAudience(now, base) {
  return (now.npa && !base.npa)
    || (now.tagForUnderAgeOfConsent && !base.tagForUnderAgeOfConsent)
    || (now.tagForChildDirectedTreatment && !base.tagForChildDirectedTreatment);
}

// Eventos do plugin AdMob 9 (show* resolve quando o anúncio abre, não quando fecha).
const BANNER_SIZE_EVENT = 'bannerAdSizeChanged';
const BANNER_IMPRESSION_EVENT = 'bannerAdImpression';
const SHOWED_EVENT = 'interstitialAdShowed';
const EV = {
  interstitial: ['interstitialAdDismissed', 'interstitialAdFailedToShow'],
  reward: ['onRewardedVideoAdDismissed', 'onRewardedVideoAdFailedToShow'],
};
// Rede de segurança se o aviso de fechar não chegar: a partida segue mesmo assim.
const CLOSE_TIMEOUT_MS = { interstitial: 60_000, reward: 90_000 };

// Liga os ouvintes ANTES de mostrar e devolve uma promessa que resolve quando o anúncio fecha
// (ou falha, ou passa do tempo limite). Nunca rejeita.
async function closeWatcher(a, names, ms) {
  let done;
  const closed = new Promise((r) => { done = r; });
  const handles = [];
  if (typeof a.addListener === 'function') {
    for (const n of names) {
      try { handles.push(await a.addListener(n, () => done())); } catch { /* segue com o tempo limite */ }
    }
  }
  const timer = setTimeout(() => done(), handles.length ? ms : 0);
  return {
    closed,
    stop: () => { clearTimeout(timer); done(); for (const h of handles) { try { h?.remove?.(); } catch { /* ok */ } } },
  };
}

const SYNC_KEY = 'migue:loja-sincronizada'; // syncPurchases da primeira abertura já feito

export function createMonetize({ plugins = () => ({}), native = () => false, getConfig = () => ({}),
  track = () => {}, storage = safeStorage(), settings = MONETIZE, age = () => null, onBanner = () => {}, brazil = inBrazil,
  onPremium = () => {}, themes = () => [], now = () => Date.now() } = {}) {
  const ads = () => (native() ? plugins().AdMob || null : null);
  const store = () => (native() ? plugins().Purchases || null : null);
  const read = () => { try { return storage?.getItem(PREMIUM_KEY) === '1'; } catch { return false; } };
  const write = (on) => { try { on ? storage?.setItem(PREMIUM_KEY, '1') : storage?.removeItem(PREMIUM_KEY); } catch { /* sem armazenamento */ } };

  let premium = read();
  const unlocked = new Set(); // vídeo assistido: 'qr' (sala completa) ou 'cat:festa', 'level:dificil', 'mode:judge'
  let roundsStarted = 0; //   rodadas começadas nesta sessão do app (QR e um celular juntos)
  let adsReady = false;
  let adsFail = ''; //  por que o AdMob não subiu na última tentativa ('consent' ou 'init'), pro evento de falha
  let storeReady = false;
  const storePrices = {}; //   preço da loja por produto (priceString), nesta sessão
  const savedPrices = (() => { //  último preço que a loja deu, guardado no celular (pra abrir sem internet)
    try { const o = JSON.parse(storage?.getItem(PRICES_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; }
  })();
  const keepPrice = (id, text) => {
    storePrices[id] = text;
    savedPrices[id] = text;
    try { storage?.setItem(PRICES_KEY, JSON.stringify(savedPrices)); } catch { /* sem armazenamento */ }
  };
  let storeLoaded = false; //  a loja já respondeu a lista de produtos
  let started = null;
  let privacyRequired = false; // formulário do Google pede o botão "Opções de anúncios"
  let adsPaused = false; //    faixa de idade ficou mais restrita depois do initialize: sem anúncio até reabrir
  let initAudience = null; //   faixa usada no initialize desta sessão
  let skipNextInterstitial = false; // a rodada liberada por vídeo não ganha intersticial em cima
  let storeBusy = 0; //    compra ou restauração em andamento
  let refreshing = null; //  conferência da compra em andamento (refresh)
  let interstitialsShown = 0; //  nesta sessão
  let nudged = false; //          oferta depois do 2º intersticial: uma vez por sessão
  let bannerCreated = false; //   showBanner já chamado nesta sessão (depois só esconde e volta)
  let bannerShown = false;
  let bannerHeight = 0;
  let bannerTracked = false;
  let bannerQueue = Promise.resolve();

  const testing = () => settings.admob.testing !== false;
  const adIds = () => (testing() ? settings.admob.test : settings.admob.live);
  const audience = () => adAudience(age());
  // Pedido de anúncio: menor de idade ou idade desconhecida sempre sem personalização (npa).
  const adOpts = (adId) => ({ adId, isTesting: testing(), npa: audience().npa });
  // Sem produto de promoção no app, ou a loja respondeu sem ele (não publicado), não existe promoção:
  // a tela não promete um preço que a loja não vende, e quem quiser compra pelo cheio.
  const offer = () => {
    const o = offerState(getConfig());
    const promoId = settings.revenuecat.promoProduct;
    const sold = promoId && (!storeLoaded || !!storePrices[promoId]);
    return sold ? o : { ...o, promo: false, until: null };
  };
  const rc = () => settings.revenuecat;
  const productIds = () => [rc().product, rc().promoProduct].filter(Boolean);
  // Produto à venda agora: o de promoção só dentro da janela.
  const currentProduct = () => (offer().promo && rc().promoProduct ? rc().promoProduct : rc().product);

  // Preço da hora e preço cheio, sempre da mesma origem (nunca "de R$ por €"):
  // 1) a loja nesta sessão; 2) o último preço que a loja deu, guardado no celular;
  // 3) em celular do Brasil, os reais da configuração; fora do Brasil, sem número.
  // Depois que a loja respondeu, só vale a loja: o que faltar fica sem número.
  function prices() {
    const ids = [currentProduct(), rc().product];
    const [now, full] = ids.map((id) => storePrices[id] || '');
    if ((now && full) || storeLoaded) return { now, full };
    const [sNow, sFull] = ids.map((id) => (typeof savedPrices[id] === 'string' ? savedPrices[id] : ''));
    if (sNow && sFull) return { now: sNow, full: sFull };
    if (now || sNow) return { now: now || sNow, full: '' };
    const o = offer();
    const br = brazil();
    return { now: priceText(null, o.promo ? o.promoBrl : o.fullBrl, br), full: priceText(null, o.fullBrl, br) };
  }

  function setPremium(info) {
    const on = !!info?.entitlements?.active?.[settings.revenuecat.entitlement];
    premium = on;
    write(on);
    return on;
  }

  // Uma tentativa por vez: o vídeo pedido cedo espera a mesma tentativa do início do app.
  let adsInflight = null;
  function startAds() {
    adsInflight ??= startAdsOnce().finally(() => { adsInflight = null; });
    return adsInflight;
  }

  async function startAdsOnce() {
    const a = ads();
    if (!a || premium || adsReady) return;
    try {
      const aud = audience();
      let consent = await a.requestConsentInfo({ tagForUnderAgeOfConsent: aud.tagForUnderAgeOfConsent });
      if (consent?.isConsentFormAvailable && consent?.status === 'REQUIRED') consent = await a.showConsentForm();
      privacyRequired = consent?.privacyOptionsRequirementStatus === 'REQUIRED';
      if (consent && consent.canRequestAds === false) { adsFail = 'consent'; return; }
      await a.initialize({
        initializeForTesting: testing(),
        tagForChildDirectedTreatment: aud.tagForChildDirectedTreatment,
        tagForUnderAgeOfConsent: aud.tagForUnderAgeOfConsent,
        ...(aud.maxAdContentRating ? { maxAdContentRating: aud.maxAdContentRating } : {}),
      });
      adsReady = true;
      adsFail = '';
      initAudience = aud;
      // A idade mudou pra uma faixa mais restrita enquanto o initialize rodava (consentimento, internet
      // lenta): o AdMob subiu com as marcas da faixa antiga, então sem anúncio até reabrir o app.
      if (stricterAudience(audience(), aud)) adsPaused = true;
      if (typeof a.addListener === 'function') {
        a.addListener(BANNER_SIZE_EVENT, (size) => {
          bannerHeight = Math.max(0, Number(size?.height) || 0);
          if (bannerShown) onBanner(bannerHeight);
        }).catch?.(() => {});
        // Conta o banner quando ele aparece de fato (impressão), uma vez por sessão.
        a.addListener(BANNER_IMPRESSION_EVENT, () => {
          if (!bannerTracked) { bannerTracked = true; track('ad_banner', {}); }
        }).catch?.(() => {});
      }
      a.prepareInterstitial(adOpts(adIds().interstitial)).catch(() => {});
    } catch { if (!adsReady) adsFail = 'init'; /* sem anúncio desta vez */ }
  }

  // Uma inicialização da loja por vez (um toque em comprar durante a abertura espera a mesma).
  let storeStarting = null;
  function startStore() {
    storeStarting ??= startStoreOnce().finally(() => { storeStarting = null; });
    return storeStarting;
  }
  async function startStoreOnce() {
    const s = store();
    const key = settings.revenuecat.androidKey;
    if (!s || !key || storeReady) return;
    try {
      await s.configure({ apiKey: key });
      storeReady = true;
      // A loja avisa sozinha quando a compra muda (Pix compensou, reembolso, compra em outro aparelho).
      try {
        await s.addCustomerInfoUpdateListener((info) => {
          if (storeBusy) return; // a compra ou a restauração aberta cuida do resultado
          const was = premium;
          const on = setPremium(info);
          if (on && !was) { track('purchase_confirmed', { via: 'listener' }); removeBanner(); }
          if (on !== was) onPremium(on);
        });
      } catch { /* versão sem o aviso: fica a conferência ao voltar pro app */ }
      // Primeira abertura depois de instalar (ou de apagar os dados): traz a compra já feita nesta
      // conta da Play sem a pessoa precisar tocar em Restaurar. Sem tela da loja.
      if (!read() && !storage?.getItem?.(SYNC_KEY)) {
        try { await s.syncPurchases(); storage?.setItem?.(SYNC_KEY, '1'); } catch { /* tenta na próxima abertura */ }
      }
      const { customerInfo } = await s.getCustomerInfo();
      setPremium(customerInfo);
      const { products } = await s.getProducts({ productIdentifiers: productIds(), type: 'NON_SUBSCRIPTION' });
      for (const p of products || []) if (p?.identifier && p.priceString) keepPrice(p.identifier, p.priceString);
      storeLoaded = true;
    } catch { /* sem internet ou loja fora: fica a compra guardada e o último preço guardado */ }
  }

  // Chamado uma vez com a tela já aberta. Loja primeiro: quem comprou não vê o consentimento de anúncio.
  function start() {
    if (!native()) return Promise.resolve();
    started ??= (async () => { await startStore(); await startAds(); })();
    return started;
  }

  // Antes de cada rodada nova (anfitrião do QR ou modo de um celular).
  // Só volta depois que o anúncio fecha, pra rodada não começar por baixo dele.
  // guest: convidado que entrou pelo app (não gasta o pulo da rodada liberada por vídeo
  // e não conta pro convite de compra, que é do anfitrião).
  // atBreak (convidado): o anfitrião está mostrando o anúncio dele agora; o convidado vê o seu se não
  // tem o Completo e já jogou ao vivo as rodadas livres do começo (played).
  // onShow (anfitrião): chamado quando o anúncio já abriu na tela (pra avisar a roda do intervalo).
  async function beforeRound(mode, { guest = false, atBreak = false, played = 0, onShow = null } = {}) {
    roundsStarted += 1;
    if (!guest && skipNextInterstitial) { skipNextInterstitial = false; return false; }
    const a = ads();
    const skip = Math.max(MIN_FREE_ROUNDS, Number(getConfig()?.ad_interstitial?.skip_first_rounds) || 0);
    const due = guest && atBreak ? !premium && played >= skip : shouldShowInterstitial(roundsStarted, getConfig(), premium);
    if (!a || !adsReady || adsPaused || !due) return false;
    const w = await closeWatcher(a, EV.interstitial, CLOSE_TIMEOUT_MS.interstitial);
    // onShow vai no evento de anúncio aberto (o show do plugin volta antes de abrir e uma falha
    // chega por evento). Sem eventos, vai quando o show volta. Nunca espera o onShow terminar.
    let opened = false;
    const fire = () => {
      if (opened || !onShow) return;
      opened = true;
      Promise.resolve().then(onShow).catch(() => { /* avisar a roda não pode travar o anúncio */ });
    };
    let showed = null;
    if (onShow && typeof a.addListener === 'function') {
      try { showed = await a.addListener(SHOWED_EVENT, fire); } catch { /* segue sem o evento */ }
    }
    try {
      await a.showInterstitial();
      if (!showed) fire();
      if (!guest) interstitialsShown += 1;
      track('ad_interstitial', { mode, round: roundsStarted });
      await w.closed;
      return true;
    } catch {
      return false;
    } finally {
      w.stop();
      try { showed?.remove?.(); } catch { /* ok */ }
      a.prepareInterstitial(adOpts(adIds().interstitial)).catch(() => {});
    }
  }

  // Vídeo com prêmio: 'ok' (liberou), 'cancelled' (fechou antes), 'offline' (sem internet)
  // ou 'unavailable' (o AdMob não tinha vídeo pra mandar agora, ou anúncio desligado).
  // what: 'qr' (sala QR completa) ou 'cat:festa', 'level:dificil', 'mode:judge'. Vale até fechar o app.
  async function watchToUnlock(what = 'qr') {
    const a = ads();
    if (!a) return 'unavailable';
    if (!adsReady) await startAds();
    if (!adsReady || adsPaused) {
      const offline = isOffline();
      track('ad_reward_fail', { code: adsPaused ? 'paused' : adsFail || 'not_ready', stage: 'start', offline });
      return offline ? 'offline' : 'unavailable';
    }
    let w = null;
    let stage = 'load';
    try {
      await a.prepareRewardVideoAd(adOpts(adIds().rewarded));
      stage = 'show';
      w = await closeWatcher(a, EV.reward, CLOSE_TIMEOUT_MS.reward);
      await a.showRewardVideoAd(); //  resolve quando ganha o prêmio, com o vídeo ainda aberto
      unlocked.add(what);
      skipNextInterstitial = true;
      const [kind, item] = what.split(':');
      track('ad_rewarded', item ? { reward: `${kind}_session`, item } : { reward: 'qr_session' });
      await w.closed; //                espera fechar antes de começar a rodada
      return 'ok';
    } catch (e) {
      if (adCancelled(e)) return 'cancelled';
      // Código 2 só quer dizer rede no carregamento (na exibição é outro erro).
      const offline = isOffline(stage === 'load' ? e : null);
      // Só o código do erro (ex.: 3 = sem vídeo pra mandar), pra ver no painel por que não veio.
      track('ad_reward_fail', { code: String(e?.code ?? '').slice(0, 12), stage, offline });
      return offline ? 'offline' : 'unavailable';
    } finally {
      w?.stop();
    }
  }

  // Compra única: 'ok', 'cancelled' ou 'unavailable' (loja ainda não configurada ou sem internet).
  // Compra o produto da hora: o de promoção dentro da janela, o cheio fora dela. Se o da promoção
  // não existir na loja, não vende o cheio no lugar (a tela mostrou o preço da promoção).
  // shown: produto da tela em que a pessoa tocou. Se a janela da promoção virou nesse meio tempo,
  // devolve 'changed' em vez de cobrar outro preço.
  async function buy(from = '', shown = null) {
    storeBusy += 1;
    try { return await buyNow(from, shown); } finally { storeBusy -= 1; }
  }
  async function buyNow(from, shown) {
    const s = store();
    if (!s || !storeReady) await startStore();
    if (!store() || !storeReady) return 'unavailable';
    const id = currentProduct();
    if (shown && shown !== id) return 'changed';
    // Dois produtos liberam o mesmo direito: confere antes se já comprou um deles (reinstalou,
    // limpou os dados), pra loja não cobrar de novo pelo outro.
    try {
      const { customerInfo } = await store().restorePurchases();
      if (setPremium(customerInfo)) { removeBanner(); return 'ok'; }
    } catch { /* segue pra compra */ }
    try {
      const { products } = await store().getProducts({ productIdentifiers: [id], type: 'NON_SUBSCRIPTION' });
      const product = (products || []).find((p) => p?.identifier === id) || null;
      if (!product) return 'unavailable';
      if (product.priceString) keepPrice(id, product.priceString);
      const { customerInfo } = await store().purchaseStoreProduct({ product });
      const ok = setPremium(customerInfo);
      if (ok) {
        track('purchase', { product: id, promo: id !== rc().product, ...(from ? { from } : {}) });
        removeBanner();
        return 'ok';
      }
      // A loja cobrou, mas o direito "Completo" não veio (produto sem ligação ao direito na
      // RevenueCat, ou atraso). Não é "sem conexão": a pessoa pagou.
      const bought = [
        ...(customerInfo?.allPurchasedProductIdentifiers || []),
        ...(customerInfo?.nonSubscriptionTransactions || []).map((t) => t?.productIdentifier),
      ].some((x) => typeof x === 'string' && (x === id || x.startsWith(`${id}:`)));
      if (bought) { track('purchase_no_entitlement', { product: id }); return 'paid'; }
      return 'unavailable';
    } catch (e) {
      if (alreadyOwned(e)) return (await restore()) === 'ok' ? 'ok' : 'unavailable';
      if (paymentPending(e)) { track('purchase_pending', { product: id }); return 'pending'; }
      return buyCancelled(e) ? 'cancelled' : 'unavailable';
    }
  }

  // Restaurar compra (troca de celular, reinstalação): 'ok', 'none' ou 'unavailable'.
  async function restore() {
    storeBusy += 1;
    try { return await restoreNow(); } finally { storeBusy -= 1; }
  }
  async function restoreNow() {
    if (!store() || !storeReady) await startStore();
    if (!store() || !storeReady) return 'unavailable';
    try {
      const { customerInfo } = await store().restorePurchases();
      if (!setPremium(customerInfo)) return 'none';
      removeBanner();
      return 'ok';
    } catch {
      return 'unavailable';
    }
  }

  // App voltou pra frente: confere de novo a compra (pagamento pendente que compensou, compra
  // feita em outro aparelho). Devolve true quando o Completo acabou de ficar ativo.
  // Uma conferência por vez, e nenhuma enquanto uma compra ou restauração está aberta.
  function refresh() {
    const s = store();
    if (!s || !storeReady || premium || storeBusy) return Promise.resolve(false);
    if (refreshing) return refreshing;
    const p = (async () => {
      try {
        const { customerInfo } = await s.getCustomerInfo();
        if (premium || storeBusy || !setPremium(customerInfo)) return false;
        track('purchase_confirmed', {});
        removeBanner();
        return true;
      } catch { return false; }
    })();
    refreshing = p;
    p.finally(() => { if (refreshing === p) refreshing = null; });
    return p;
  }

  // Opções de anúncio (exigência do formulário de consentimento do Google).
  async function adChoices() {
    const a = ads();
    if (!a) return false;
    try { await a.showPrivacyOptionsForm(); return true; } catch { return false; }
  }

  // Faixa de idade trocada no meio da sessão. As marcas do initialize só valem pra sessão inteira:
  // se a nova faixa pede mais cuidado, os anúncios param até o app abrir de novo.
  // Se pede menos, o próximo intersticial já sai com o npa novo.
  function ageChanged() {
    const a = ads();
    if (!a || !adsReady || !initAudience) return false;
    if (stricterAudience(audience(), initAudience)) { adsPaused = true; removeBanner(); return true; }
    a.prepareInterstitial(adOpts(adIds().interstitial)).catch(() => {});
    return false;
  }

  // Banner só nas telas de configuração. Mostra uma vez e depois só esconde e volta, sem pedir outro anúncio
  // a cada troca de tela. Chamadas em fila, porque cada uma espera o plugin.
  function banner(want) {
    bannerQueue = bannerQueue.then(() => bannerStep(want)).catch(() => {});
    return bannerQueue;
  }
  async function bannerStep(want) {
    const a = ads();
    const id = adIds().banner;
    const can = !!a && adsReady && !adsPaused && !premium && !!id;
    if (want && can && !bannerShown) {
      if (bannerCreated) await a.resumeBanner();
      else {
        await a.showBanner({ ...adOpts(id), adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0 });
        bannerCreated = true;
      }
      bannerShown = true;
      onBanner(bannerHeight);
    } else if ((!want || !can) && bannerShown && a) {
      bannerShown = false;
      onBanner(0);
      await a.hideBanner();
    }
  }
  // Na mesma fila do banner, pra um mostrar que ainda está em andamento não voltar depois da remoção.
  function removeBanner() {
    bannerQueue = bannerQueue.then(async () => {
      const a = ads();
      const had = bannerCreated;
      bannerShown = false;
      bannerCreated = false;
      onBanner(0);
      if (a && had) await a.removeBanner();
    }).catch(() => {});
  }

  const weekly = () => weeklyCat(themes(), getConfig(), now());
  const lockedNow = (kind, id) => native() && isLocked(kind, id, getConfig(), premium, unlocked, weekly());

  return {
    start,
    beforeRound,
    ageChanged,
    refresh,
    watchToUnlock,
    watchForQr: () => watchToUnlock('qr'),
    banner,
    buy,
    restore,
    adChoices,
    available: () => native(),
    needsAdChoices: () => native() && !premium && privacyRequired,
    canBuy: () => native() && !!settings.revenuecat.androidKey,
    isPremium: () => premium,
    qrLocked: (players) => native() && qrNeedsUnlock(players, getConfig(), premium, unlocked.has('qr')),
    // Sala QR com limite (grátis e sem vídeo assistido): mostra o aviso do limite na sala.
    qrLimited: () => native() && !premium && !unlocked.has('qr'),
    qrMax: () => getConfig()?.qr_free_max_players ?? 5,
    // Tema, nível ou modo do Migué Completo ainda trancado nesta sessão.
    locked: lockedNow,
    // Tema do Completo que está grátis esta semana (null no navegador, com o Completo ou desligado).
    weeklyCat: () => (native() && !premium ? weekly() : null),
    // Temas que o "Todos os temas" pode sortear agora (null = todos).
    // Se a configuração deixar a lista vazia, usa os temas grátis padrão (nunca "todos" por engano).
    allowedCats: (ids) => {
      if (!ids.some((id) => lockedNow('cat', id))) return null;
      const open = ids.filter((id) => !lockedNow('cat', id));
      return open.length ? open : ids.filter((id) => FREE_DEFAULT.cats.includes(id));
    },
    // Produto à venda agora (a tela guarda e manda de volta no buy).
    productNow: currentProduct,
    // Preço da hora (o da promoção dentro da janela) e o preço cheio, para riscar na oferta.
    price: () => prices().now,
    fullPrice: () => prices().full,
    offer,
    // Depois do 2º intersticial da sessão, uma vez: hora de lembrar que dá pra tirar os anúncios.
    takeNudge: () => {
      if (nudged || premium || interstitialsShown < 2 || !native() || !rc().androidKey) return false;
      nudged = true;
      return true;
    },
  };
}
