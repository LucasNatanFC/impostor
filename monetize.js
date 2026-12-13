// Anúncios (AdMob) e compra única "Migué Completo" (RevenueCat), só no app nativo.
// No navegador nada daqui aparece: sem anúncio, sem compra e sem limite.
//
// Regras da v1 (skill de monetização):
// - intersticial só no celular de quem conduz o jogo, entre partidas, nunca nas primeiras
//   (app_config.ad_interstitial: skip_first_rounds e every_n_rounds);
// - vídeo com prêmio só quando a pessoa escolhe, para liberar a sala QR completa nesta sessão;
// - a compra tira os anúncios e libera o QR sem limite, para sempre neste aparelho/conta da loja.
// Nada aqui pode travar o jogo: se o anúncio ou a loja falham, a partida segue.

import { MONETIZE } from './config.js';

const PREMIUM_KEY = 'impostor:completo';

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

// Preço mostrado na tela: o da loja quando chega, senão o da configuração remota.
export function priceText(storePrice, cfg) {
  if (storePrice) return storePrice;
  const v = cfg?.price_brl ?? 7.9;
  return `R$ ${v.toFixed(2).replace('.', ',')}`;
}

const safeStorage = () => {
  try { return globalThis.localStorage; } catch { return null; }
};

// Vídeo fechado antes do fim (AdMob) e compra desistida ou já feita (RevenueCat: códigos 1 e 6).
const adCancelled = (e) => e?.code === 'REWARDED_AD_CANCELLED';
const buyCancelled = (e) => e?.userCancelled === true || e?.data?.userCancelled === true || String(e?.code) === '1';
const alreadyOwned = (e) => String(e?.code) === '6';

// Eventos do plugin AdMob 9 (show* resolve quando o anúncio abre, não quando fecha).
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

export function createMonetize({ plugins = () => ({}), native = () => false, getConfig = () => ({}),
  track = () => {}, storage = safeStorage(), settings = MONETIZE, age = () => null } = {}) {
  const ads = () => (native() ? plugins().AdMob || null : null);
  const store = () => (native() ? plugins().Purchases || null : null);
  const read = () => { try { return storage?.getItem(PREMIUM_KEY) === '1'; } catch { return false; } };
  const write = (on) => { try { on ? storage?.setItem(PREMIUM_KEY, '1') : storage?.removeItem(PREMIUM_KEY); } catch { /* sem armazenamento */ } };

  let premium = read();
  let qrUnlocked = false; //  vídeo assistido: sala QR completa até fechar o app
  let roundsStarted = 0; //   rodadas começadas nesta sessão do app (QR e um celular juntos)
  let adsReady = false;
  let storeReady = false;
  let storePrice = null;
  let started = null;
  let privacyRequired = false; // formulário do Google pede o botão "Opções de anúncios"
  let adsPaused = false; //    faixa de idade ficou mais restrita depois do initialize: sem anúncio até reabrir
  let initAudience = null; //   faixa usada no initialize desta sessão
  let skipNextInterstitial = false; // a rodada liberada por vídeo não ganha intersticial em cima

  const testing = () => settings.admob.testing !== false;
  const adIds = () => (testing() ? settings.admob.test : settings.admob.live);
  const audience = () => adAudience(age());
  // Pedido de anúncio: menor de idade ou idade desconhecida sempre sem personalização (npa).
  const adOpts = (adId) => ({ adId, isTesting: testing(), npa: audience().npa });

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
      if (consent && consent.canRequestAds === false) return;
      await a.initialize({
        initializeForTesting: testing(),
        tagForChildDirectedTreatment: aud.tagForChildDirectedTreatment,
        tagForUnderAgeOfConsent: aud.tagForUnderAgeOfConsent,
        ...(aud.maxAdContentRating ? { maxAdContentRating: aud.maxAdContentRating } : {}),
      });
      adsReady = true;
      initAudience = aud;
      a.prepareInterstitial(adOpts(adIds().interstitial)).catch(() => {});
    } catch { /* sem anúncio desta vez */ }
  }

  async function startStore() {
    const s = store();
    const key = settings.revenuecat.androidKey;
    if (!s || !key) return;
    try {
      await s.configure({ apiKey: key });
      storeReady = true;
      const { customerInfo } = await s.getCustomerInfo();
      setPremium(customerInfo);
      const { products } = await s.getProducts({ productIdentifiers: [settings.revenuecat.product], type: 'NON_SUBSCRIPTION' });
      storePrice = products?.[0]?.priceString || null;
    } catch { /* sem internet ou loja fora: usa o que estava guardado */ }
  }

  // Chamado uma vez com a tela já aberta. Loja primeiro: quem comprou não vê o consentimento de anúncio.
  function start() {
    if (!native()) return Promise.resolve();
    started ??= (async () => { await startStore(); await startAds(); })();
    return started;
  }

  // Antes de cada rodada nova (anfitrião do QR ou modo de um celular).
  // Só volta depois que o anúncio fecha, pra rodada não começar por baixo dele.
  async function beforeRound(mode) {
    roundsStarted += 1;
    if (skipNextInterstitial) { skipNextInterstitial = false; return false; }
    const a = ads();
    if (!a || !adsReady || adsPaused || !shouldShowInterstitial(roundsStarted, getConfig(), premium)) return false;
    const w = await closeWatcher(a, EV.interstitial, CLOSE_TIMEOUT_MS.interstitial);
    try {
      await a.showInterstitial();
      track('ad_interstitial', { mode, round: roundsStarted });
      await w.closed;
      return true;
    } catch {
      return false;
    } finally {
      w.stop();
      a.prepareInterstitial(adOpts(adIds().interstitial)).catch(() => {});
    }
  }

  // Vídeo com prêmio: 'ok' (liberou), 'cancelled' (fechou antes) ou 'unavailable'.
  async function watchForQr() {
    const a = ads();
    if (!a) return 'unavailable';
    if (!adsReady) await startAds();
    if (!adsReady || adsPaused) return 'unavailable';
    let w = null;
    try {
      await a.prepareRewardVideoAd(adOpts(adIds().rewarded));
      w = await closeWatcher(a, EV.reward, CLOSE_TIMEOUT_MS.reward);
      await a.showRewardVideoAd(); //  resolve quando ganha o prêmio, com o vídeo ainda aberto
      qrUnlocked = true;
      skipNextInterstitial = true;
      track('ad_rewarded', { reward: 'qr_session' });
      await w.closed; //                espera fechar antes de começar a rodada
      return 'ok';
    } catch (e) {
      return adCancelled(e) ? 'cancelled' : 'unavailable';
    } finally {
      w?.stop();
    }
  }

  // Compra única: 'ok', 'cancelled' ou 'unavailable' (loja ainda não configurada ou sem internet).
  async function buy() {
    const s = store();
    if (!s || !storeReady) await startStore();
    if (!store() || !storeReady) return 'unavailable';
    try {
      const { products } = await store().getProducts({ productIdentifiers: [settings.revenuecat.product], type: 'NON_SUBSCRIPTION' });
      if (!products?.length) return 'unavailable';
      const { customerInfo } = await store().purchaseStoreProduct({ product: products[0] });
      const ok = setPremium(customerInfo);
      if (ok) track('purchase', { product: settings.revenuecat.product });
      return ok ? 'ok' : 'unavailable';
    } catch (e) {
      if (alreadyOwned(e)) return (await restore()) === 'ok' ? 'ok' : 'unavailable';
      return buyCancelled(e) ? 'cancelled' : 'unavailable';
    }
  }

  // Restaurar compra (troca de celular, reinstalação): 'ok', 'none' ou 'unavailable'.
  async function restore() {
    if (!store() || !storeReady) await startStore();
    if (!store() || !storeReady) return 'unavailable';
    try {
      const { customerInfo } = await store().restorePurchases();
      return setPremium(customerInfo) ? 'ok' : 'none';
    } catch {
      return 'unavailable';
    }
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
    const now = audience();
    const stricter = (now.npa && !initAudience.npa)
      || (now.tagForUnderAgeOfConsent && !initAudience.tagForUnderAgeOfConsent)
      || (now.tagForChildDirectedTreatment && !initAudience.tagForChildDirectedTreatment);
    if (stricter) { adsPaused = true; return true; }
    a.prepareInterstitial(adOpts(adIds().interstitial)).catch(() => {});
    return false;
  }

  return {
    start,
    beforeRound,
    ageChanged,
    watchForQr,
    buy,
    restore,
    adChoices,
    available: () => native(),
    needsAdChoices: () => native() && !premium && privacyRequired,
    canBuy: () => native() && !!settings.revenuecat.androidKey,
    isPremium: () => premium,
    qrLocked: (players) => native() && qrNeedsUnlock(players, getConfig(), premium, qrUnlocked),
    // Sala QR com limite (grátis e sem vídeo assistido): mostra o aviso do limite na sala.
    qrLimited: () => native() && !premium && !qrUnlocked,
    qrMax: () => getConfig()?.qr_free_max_players ?? 5,
    price: () => priceText(storePrice, getConfig()),
  };
}
