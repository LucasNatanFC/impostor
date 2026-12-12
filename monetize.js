// Anúncios (AdMob) e compra única "Impostor Completo" (RevenueCat), só no app nativo.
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

// Antes de começar a rodada `next` (1, 2, 3...) desta sessão: mostra o intersticial?
// Com skip 2 e every 2: a 1ª e a 2ª partidas ficam livres, e o anúncio aparece
// antes da 3ª, da 5ª, da 7ª.
export function shouldShowInterstitial(next, cfg, premium = false) {
  if (premium || !Number.isInteger(next)) return false;
  const skip = cfg?.ad_interstitial?.skip_first_rounds ?? 2;
  const every = Math.max(1, cfg?.ad_interstitial?.every_n_rounds ?? 2);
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

const cancelled = (e) => e?.userCancelled === true || e?.data?.userCancelled === true
  || String(e?.code) === '1' || /cancel/i.test(e?.message || '') || e?.code === 'REWARDED_AD_CANCELLED';

export function createMonetize({ plugins = () => ({}), native = () => false, getConfig = () => ({}),
  track = () => {}, storage = safeStorage(), settings = MONETIZE } = {}) {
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

  const testing = () => settings.admob.testing !== false;
  const adIds = () => (testing() ? settings.admob.test : settings.admob.live);

  function setPremium(info) {
    const on = !!info?.entitlements?.active?.[settings.revenuecat.entitlement];
    premium = on;
    write(on);
    return on;
  }

  async function startAds() {
    const a = ads();
    if (!a || premium) return;
    try {
      let consent = await a.requestConsentInfo();
      if (consent?.isConsentFormAvailable && consent?.status === 'REQUIRED') consent = await a.showConsentForm();
      if (consent && consent.canRequestAds === false) return;
      await a.initialize({ initializeForTesting: testing() });
      adsReady = true;
      a.prepareInterstitial({ adId: adIds().interstitial, isTesting: testing() }).catch(() => {});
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

  // Antes de cada rodada nova (anfitrião do QR ou modo de um celular). Espera o anúncio fechar.
  async function beforeRound(mode) {
    roundsStarted += 1;
    const a = ads();
    if (!a || !adsReady || !shouldShowInterstitial(roundsStarted, getConfig(), premium)) return false;
    try {
      await a.showInterstitial();
      track('ad_interstitial', { mode, round: roundsStarted });
      return true;
    } catch {
      return false;
    } finally {
      a.prepareInterstitial({ adId: adIds().interstitial, isTesting: testing() }).catch(() => {});
    }
  }

  // Vídeo com prêmio: 'ok' (liberou), 'cancelled' (fechou antes) ou 'unavailable'.
  async function watchForQr() {
    const a = ads();
    if (!a) return 'unavailable';
    if (!adsReady) await startAds();
    if (!adsReady) return 'unavailable';
    try {
      await a.prepareRewardVideoAd({ adId: adIds().rewarded, isTesting: testing() });
      await a.showRewardVideoAd();
      qrUnlocked = true;
      track('ad_rewarded', { reward: 'qr_session' });
      return 'ok';
    } catch (e) {
      return cancelled(e) ? 'cancelled' : 'unavailable';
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
      return cancelled(e) ? 'cancelled' : 'unavailable';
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

  return {
    start,
    beforeRound,
    watchForQr,
    buy,
    restore,
    adChoices,
    available: () => native(),
    canBuy: () => native() && !!settings.revenuecat.androidKey,
    isPremium: () => premium,
    qrLocked: (players) => native() && qrNeedsUnlock(players, getConfig(), premium, qrUnlocked),
    price: () => priceText(storePrice, getConfig()),
  };
}
