// Anúncios e compra única (monetize.js) com plugins falsos do AdMob e da RevenueCat, sem rede.
//   node tests/monetize.mjs
import assert from 'node:assert/strict';
import { createMonetize, shouldShowInterstitial, qrNeedsUnlock, priceText, adAudience, offerState, isLocked, freeTier, createGuestAdTracker, FREE_DEFAULT, weeklyCat, weekNumber, weekEnds } from '../monetize.js';

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks += 1; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks += 1; };

const CFG = { qr_free_max_players: 5, ad_interstitial: { skip_first_rounds: 2, every_n_rounds: 2 }, price_brl: 7.9 };

// Regra do intersticial: livres a 1ª e a 2ª; anúncio antes da 3ª, 5ª, 7ª.
eq([1, 2, 3, 4, 5, 6, 7].filter((n) => shouldShowInterstitial(n, CFG)), [3, 5, 7], 'ritmo padrão');
eq([1, 2, 3, 4, 5].filter((n) => shouldShowInterstitial(n, { ad_interstitial: { skip_first_rounds: 0, every_n_rounds: 1 } })), [3, 5], 'configuração remota não deixa anúncio mais frequente que o mínimo');
eq([1, 2, 3, 4, 5, 6, 7, 8].filter((n) => shouldShowInterstitial(n, { ad_interstitial: { skip_first_rounds: 3, every_n_rounds: 3 } })), [4, 7], 'pula 3, a cada 3');
ok(!shouldShowInterstitial(3, CFG, true), 'quem comprou não vê anúncio');
eq([1, 2, 3, 4, 5].filter((n) => shouldShowInterstitial(n, { ad_interstitial: { skip_first_rounds: 'x', every_n_rounds: 0 } })), [3, 5], 'valor estranho cai no mínimo');

// Limite do QR grátis.
ok(!qrNeedsUnlock(5, CFG), '5 pessoas cabem no grátis');
ok(qrNeedsUnlock(6, CFG), '6 pessoas pedem liberação');
ok(!qrNeedsUnlock(6, CFG, true), 'comprou: sem limite');
ok(!qrNeedsUnlock(6, CFG, false, true), 'vídeo assistido: sem limite na sessão');
eq(priceText(null, 19.9, true), 'R$ 19,90', 'sem loja, celular do Brasil: preço da configuração');
eq(priceText(null, 19.9, false), '', 'sem loja, fora do Brasil: sem número, nunca R$');
eq(priceText('R$ 18,99', 19.9), 'R$ 18,99', 'preço da loja vence');
eq(priceText('9,90 €', 19.9, false), '9,90 €', 'preço da loja em euro, fora do Brasil');

// Oferta: R$ 19,90 cheio; R$ 9,90 só dentro da janela, até o fim do dia em Brasília.
{
  const at = (iso) => Date.parse(iso);
  const promo = { offer: { promo_until: '2027-01-12' } };
  eq(offerState({}).promo, false, 'sem data: preço cheio');
  eq(offerState({}).fullBrl, 19.9, 'cheio padrão R$ 19,90');
  eq(offerState(CFG).fullBrl, 19.9, 'o price_brl antigo (7,90) não vale mais');
  const p = offerState(promo, at('2027-01-12T23:59:00-03:00'));
  ok(p.promo && p.promoBrl === 9.9 && p.until === '12/01', 'último dia da promoção, à noite em Brasília');
  ok(!offerState(promo, at('2027-01-13T00:00:00-03:00')).promo, 'dia seguinte: acabou');
  ok(!offerState({ offer: { promo_until: 'amanhã' } }).promo, 'data inválida: sem promoção');
  ok(!offerState({ offer: { promo_until: '2027-01-12', promo_brl: 25 } }, at('2027-01-01T12:00:00Z')).promo, 'promoção maior que o cheio é ignorada');
  eq(offerState({ offer: { promo_until: '2027-02-20', promo_label: 'Promoção de Carnaval' } }, at('2027-02-10T12:00:00Z')).label, 'Promoção de Carnaval', 'nome da promoção vem da configuração');
  eq(offerState(promo, at('2027-01-01T12:00:00Z')).kind, 'launch', 'padrão é lançamento (sem riscar o cheio)');
  eq(offerState({ offer: { promo_until: '2027-02-20', promo_kind: 'sale' } }, at('2027-02-10T12:00:00Z')).kind, 'sale', 'promoção depois do lançamento');
  ok(!offerState({ offer: { promo_until: '2027-02-30' } }, at('2027-02-10T12:00:00Z')).promo, 'data que não existe: sem promoção');
  ok(!offerState({ offer: { promo_until: '2099-01-01' } }, at('2027-01-01T12:00:00Z')).promo, 'janela longa demais (erro de digitação): sem promoção');
  eq(offerState(promo, at('2026-12-20T12:00:00Z')).until, '12/01/2027', 'virada de ano mostra o ano');
}

// Trancas do grátis: 5 temas, Fácil e Médio; palavra parecida e juiz no Completo.
{
  ok(!isLocked('cat', 'comida', {}) && !isLocked('cat', 'festa', {}), 'temas grátis');
  ok(isLocked('cat', 'transporte', {}) && isLocked('cat', 'ideias', {}), 'temas do Completo');
  ok(['escola', 'filmes', 'internet', 'brasil'].every((id) => isLocked('cat', id, {})), 'temas novos são do Completo');
  ok(!isLocked('cat', 'tudo', {}), '"Todos os temas" nunca tranca');
  ok(!isLocked('level', 'medio', {}) && isLocked('level', 'dificil', {}) && isLocked('level', 'impossivel', {}), 'níveis');
  ok(isLocked('mode', 'similar', {}) && isLocked('mode', 'judge', {}), 'modos do Completo');
  ok(!isLocked('cat', 'transporte', {}, true), 'quem comprou não vê tranca');
  ok(!isLocked('cat', 'transporte', {}, false, new Set(['cat:transporte'])), 'vídeo libera o tema na sessão');
  ok(!isLocked('cat', 'transporte', { free_tier: { cats: ['transporte'] } }), 'lista grátis vem da configuração');
  eq(freeTier({ free_tier: { cats: 'x' } }).cats.length, 5, 'configuração estranha cai no padrão');
}

// Armazenamento falso.
const mem = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

function fakeAdMob({ consent = { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false }, rewardCancels = false, events = false } = {}) {
  const log = [];
  const listeners = new Map();
  const fire = (name) => { for (const f of listeners.get(name) || []) f(); };
  const extra = events ? {
    addListener: async (name, f) => {
      listeners.set(name, [...(listeners.get(name) || []), f]);
      return { remove: async () => { listeners.set(name, (listeners.get(name) || []).filter((x) => x !== f)); } };
    },
  } : {};
  return {
    log, fire, listeners, ...extra,
    requestConsentInfo: async () => { log.push('consentInfo'); return consent; },
    showConsentForm: async () => { log.push('consentForm'); return { ...consent, status: 'OBTAINED', canRequestAds: true }; },
    initialize: async (o) => { log.push(`init:${o.initializeForTesting}`); },
    prepareInterstitial: async (o) => { log.push(`prep:${o.isTesting}`); },
    showInterstitial: async () => { log.push('interstitial'); },
    prepareRewardVideoAd: async () => { log.push('prepReward'); },
    showRewardVideoAd: async () => {
      log.push('reward');
      if (rewardCancels) { const e = new Error('closed'); e.code = 'REWARDED_AD_CANCELLED'; throw e; }
      log.push('rewarded');
      return { type: 'qr', amount: 1 };
    },
    showPrivacyOptionsForm: async () => { log.push('privacy'); },
  };
}

function fakePurchases({ owned = false, cancel = false, noPromo = false } = {}) {
  const log = [];
  const info = (on) => ({ entitlements: { active: on ? { completo: { isActive: true } } : {} } });
  let has = owned;
  return {
    log,
    configure: async (o) => { log.push(`configure:${o.apiKey}`); },
    getCustomerInfo: async () => ({ customerInfo: info(has) }),
    getProducts: async (o) => {
      log.push(`products:${o.productIdentifiers.join(',')}:${o.type}`);
      const all = [{ identifier: 'impostor_completo', priceString: 'R$ 19,90' }, ...(noPromo ? [] : [{ identifier: 'impostor_completo_promo', priceString: 'R$ 9,90' }])];
      return { products: all.filter((p) => o.productIdentifiers.includes(p.identifier)) };
    },
    purchaseStoreProduct: async ({ product }) => {
      if (cancel) { const e = new Error('Purchase was cancelled.'); e.code = '1'; throw e; }
      log.push(`buy:${product.identifier}`);
      has = true;
      return { customerInfo: info(true), productIdentifier: product.identifier };
    },
    restorePurchases: async () => ({ customerInfo: info(has) }),
  };
}

function fakePurchasesOwnedError() {
  const p = fakePurchases({ owned: false });
  p.purchaseStoreProduct = async () => { const e = new Error('already owned'); e.code = '6'; throw e; };
  p.restorePurchases = async () => ({ customerInfo: { entitlements: { active: { completo: { isActive: true } } } } });
  return p;
}

const tick = () => new Promise((r) => setTimeout(r, 5));

const SETTINGS = (key = 'goog_teste') => ({
  admob: { testing: true, test: { interstitial: 'teste-int', rewarded: 'teste-rew' }, live: { interstitial: '', rewarded: '' } },
  revenuecat: { androidKey: key, product: 'impostor_completo', promoProduct: 'impostor_completo_promo', entitlement: 'completo' },
});

// Tema da semana: um tema do Completo grátis por semana, em rodízio, virando na segunda 0h de Brasília.
{
  const ids = ['comida', 'lugares', 'animais', 'objetos', 'festa', 'profissoes', 'lazer', 'ideias', 'transporte', 'escola', 'filmes', 'internet', 'brasil'];
  const paid = ids.filter((id) => !FREE_DEFAULT.cats.includes(id));
  const at = (iso) => Date.parse(iso);
  eq(weekNumber(at('2026-12-14T02:59:00Z')) + 1, weekNumber(at('2026-12-14T03:00:00Z')), 'semana vira na segunda 0h de Brasília');
  eq(weekNumber(at('2026-12-14T03:00:00Z')), weekNumber(at('2026-12-20T23:59:00-03:00')), 'domingo à noite ainda é a mesma semana');
  eq(new Date(weekEnds(at('2026-12-16T12:00:00Z'))).toISOString(), '2026-12-21T03:00:00.000Z', 'fim da semana: segunda 0h');
  const seen = new Set();
  for (let w = 0; w < paid.length; w += 1) {
    const id = weeklyCat(ids, {}, at('2026-12-14T12:00:00Z') + w * 7 * 86400000);
    ok(paid.includes(id), `semana ${w}: tema do Completo (${id})`);
    seen.add(id);
  }
  eq(seen.size, paid.length, 'em 8 semanas passam os 8 temas do Completo, sem repetir');
  const now = at('2026-12-16T12:00:00Z');
  const wk = weeklyCat(ids, {}, now);
  eq(weeklyCat(ids, {}, now), weeklyCat(ids, {}, now + 3600000), 'mesmo tema durante a semana');
  ok(!isLocked('cat', wk, {}, false, new Set(), wk), 'tema da semana não tranca');
  ok(paid.filter((id) => id !== wk).every((id) => isLocked('cat', id, {}, false, new Set(), wk)), 'os outros continuam trancados');
  ok(isLocked('level', 'dificil', {}, false, new Set(), wk), 'nível continua trancado');
  eq(weeklyCat(ids, { weekly_free: false }, now), null, 'configuração desliga o rodízio');
  eq(weeklyCat(ids, { weekly_free: 'filmes' }, now), 'filmes', 'configuração fixa um tema');
  eq(weeklyCat(ids, { weekly_free: 'comida' }, now), wk, 'tema grátis fixado não vale: segue o rodízio');
  eq(weeklyCat(['comida', 'festa'], {}, now), null, 'sem tema pago: nenhum');
  const app = createMonetize({ native: () => true, getConfig: () => ({}), storage: mem(), settings: SETTINGS(), themes: () => ids, now: () => now });
  eq(app.weeklyCat(), wk, 'app: tema da semana');
  ok(!app.locked('cat', wk) && app.locked('cat', paid.find((id) => id !== wk)), 'app: só o da semana abre');
  ok(app.allowedCats(ids).includes(wk), 'app: "Todos os temas" do grátis sorteia o da semana');
  const web = createMonetize({ native: () => false, getConfig: () => ({}), storage: mem(), settings: SETTINGS(), themes: () => ids, now: () => now });
  eq(web.weeklyCat(), null, 'site: sem tema da semana (lá nada tranca)');
}

// No navegador nada acontece.
{
  const web = createMonetize({ native: () => false, plugins: () => ({ AdMob: fakeAdMob() }), getConfig: () => CFG, storage: mem(), settings: SETTINGS() });
  await web.start();
  for (let i = 0; i < 5; i += 1) ok(!(await web.beforeRound('qr')), 'site: nunca mostra anúncio');
  ok(!web.qrLocked(20), 'site: sem limite');
  ok(!web.available() && !web.canBuy(), 'site: sem compra');
}

// App: consentimento antes de iniciar, intersticial nas rodadas certas, eventos sem dado pessoal.
{
  const ad = fakeAdMob();
  const rc = fakePurchases();
  const events = [];
  const m = createMonetize({ native: () => true, plugins: () => ({ AdMob: ad, Purchases: rc }), getConfig: () => CFG,
    storage: mem(), settings: SETTINGS(), track: (e, p) => events.push([e, p]) });
  await m.start();
  eq(ad.log.slice(0, 4), ['consentInfo', 'consentForm', 'init:true', 'prep:true'], 'consentimento antes do AdMob, em modo teste');
  ok(rc.log[0] === 'configure:goog_teste', 'RevenueCat configurada com a chave');
  ok(rc.log.includes('products:impostor_completo,impostor_completo_promo:NON_SUBSCRIPTION'), 'busca os dois produtos não consumíveis');
  eq(m.price(), 'R$ 19,90', 'sem promoção: preço cheio da loja');
  ok(m.locked('cat', 'transporte') && !m.locked('cat', 'comida'), 'app: tema do Completo trancado');
  eq(m.allowedCats(['comida', 'transporte', 'festa']), ['comida', 'festa'], '"Todos os temas" no grátis só sorteia os liberados');
  eq(m.allowedCats(['transporte', 'ideias', 'comida']), ['comida'], 'nunca devolve lista vazia');
  const shown = [];
  for (let n = 1; n <= 7; n += 1) if (await m.beforeRound(n % 2 ? 'qr' : 'one_phone')) shown.push(n);
  eq(shown, [3, 5, 7], 'anúncio só antes da 3ª, 5ª e 7ª rodadas');
  ok(events.every(([e, p]) => e === 'ad_interstitial' && Object.keys(p).every((k) => ['mode', 'round'].includes(k))), 'evento só com modo e rodada');

  // Limite do QR e vídeo com prêmio.
  ok(m.qrLocked(6), '6 pessoas no QR pedem liberação');
  eq(await m.watchForQr(), 'ok', 'vídeo assistido');
  ok(!m.qrLocked(12), 'depois do vídeo a sala abre na sessão');

  // Vídeo libera um tema só nesta sessão.
  eq(await m.watchToUnlock('cat:transporte'), 'ok', 'vídeo pelo tema');
  ok(!m.locked('cat', 'transporte') && m.locked('cat', 'ideias'), 'libera só o tema escolhido');
  ok(events.some(([e, p]) => e === 'ad_rewarded' && p.reward === 'cat_session' && p.item === 'transporte'), 'evento do vídeo com o tema');

  // Compra: libera, tira anúncios e fica guardada.
  ok(m.canBuy(), 'com chave dá pra comprar');
  eq(await m.buy('menu'), 'ok', 'compra feita');
  ok(rc.log.includes('buy:impostor_completo'), 'fora da promoção compra o produto cheio');
  ok(m.isPremium(), 'compra ativa');
  ok(!m.locked('level', 'impossivel') && m.allowedCats(['comida', 'ideias']) === null, 'compra destranca tudo');
  ok(events.some(([e, p]) => e === 'purchase' && p.promo === false && p.from === 'menu'), 'evento de compra com preço cheio e origem');
  ok(!(await m.beforeRound('qr')), 'sem anúncio depois da compra');
  ok(events.some(([e]) => e === 'purchase'), 'evento de compra');
}

// Promoção: mostra R$ 9,90 com o cheio riscado e compra o produto da promoção.
{
  const rc = fakePurchases();
  const far = new Date(Date.now() + 10 * 86400e3).toISOString().slice(0, 10);
  const cfg = { ...CFG, offer: { promo_until: far } };
  const m = createMonetize({ native: () => true, plugins: () => ({ Purchases: rc }), getConfig: () => cfg, storage: mem(), settings: SETTINGS() });
  await m.start();
  ok(m.offer().promo, 'promoção ativa');
  eq([m.price(), m.fullPrice()], ['R$ 9,90', 'R$ 19,90'], 'preço da promoção e cheio, da loja');
  eq(await m.buy(), 'ok', 'compra na promoção');
  ok(rc.log.includes('buy:impostor_completo_promo'), 'compra o produto da promoção');

  // Produto da promoção ainda não existe na loja: a tela volta pro cheio e vende o cheio.
  const rc2 = fakePurchases({ noPromo: true });
  const m2 = createMonetize({ native: () => true, plugins: () => ({ Purchases: rc2 }), getConfig: () => cfg, storage: mem(), settings: SETTINGS() });
  await m2.start();
  ok(!m2.offer().promo && m2.price() === 'R$ 19,90', 'loja sem o produto da promoção: sem promoção na tela');
  eq(await m2.buy('menu', m2.productNow()), 'ok', 'vende o cheio');
  ok(rc2.log.includes('buy:impostor_completo'), 'comprou o produto cheio');

  // A janela virou entre abrir a oferta e tocar em comprar: não cobra outro preço.
  const m4 = createMonetize({ native: () => true, plugins: () => ({ Purchases: fakePurchases() }), getConfig: () => cfg, storage: mem(), settings: SETTINGS() });
  await m4.start();
  eq(await m4.buy('menu', 'impostor_completo'), 'changed', 'preço mudou: avisa em vez de cobrar');

  // Já comprou um dos dois (reinstalou): restaura em vez de cobrar o outro.
  const rc5 = fakePurchases();
  const m5 = createMonetize({ native: () => true, plugins: () => ({ Purchases: rc5 }), getConfig: () => cfg, storage: mem(), settings: SETTINGS() });
  await m5.start();
  rc5.restorePurchases = async () => ({ customerInfo: { entitlements: { active: { completo: { isActive: true } } } } });
  eq(await m5.buy(), 'ok', 'compra anterior achada');
  ok(!rc5.log.some((x) => x.startsWith('buy:')), 'sem cobrança nova');

  // Sem produto de promoção configurado no app: não existe promoção.
  const s3 = SETTINGS(); s3.revenuecat.promoProduct = '';
  const m3 = createMonetize({ native: () => true, plugins: () => ({ Purchases: fakePurchases() }), getConfig: () => cfg, storage: mem(), settings: s3 });
  await m3.start();
  ok(!m3.offer().promo && m3.price() === 'R$ 19,90', 'sem produto de promoção, preço cheio');
}

// Preço fora do Brasil (Portugal): nunca R$, nunca moedas misturadas.
{
  const far = new Date(Date.now() + 10 * 86400e3).toISOString().slice(0, 10);
  const cfg = { ...CFG, offer: { promo_until: far, promo_kind: 'sale' } };
  const eur = () => {
    const p = fakePurchases();
    p.getProducts = async () => ({ products: [{ identifier: 'impostor_completo', priceString: '9,90 €' }, { identifier: 'impostor_completo_promo', priceString: '4,99 €' }] });
    return p;
  };
  const offline = () => { const p = fakePurchases(); p.getProducts = async () => { throw new Error('sem internet'); }; return p; };
  const mk = (rc, storage, brazil) => createMonetize({ native: () => true, plugins: () => ({ Purchases: rc }), getConfig: () => cfg, storage, settings: SETTINGS(), brazil: () => brazil });

  const pt = mk(eur(), mem(), false);
  await pt.start();
  eq([pt.price(), pt.fullPrice()], ['4,99 €', '9,90 €'], 'Portugal: preços da loja em euro');

  const ptOff = mk(offline(), mem(), false);
  await ptOff.start();
  eq([ptOff.price(), ptOff.fullPrice()], ['', ''], 'Portugal sem internet, nada guardado: sem número');

  const brOff = mk(offline(), mem(), true);
  await brOff.start();
  eq([brOff.price(), brOff.fullPrice()], ['R$ 9,90', 'R$ 19,90'], 'Brasil sem internet: reais da configuração');

  const kept = mem();
  await mk(eur(), kept, true).start();
  const again = mk(offline(), kept, true);
  await again.start();
  eq([again.price(), again.fullPrice()], ['4,99 €', '9,90 €'], 'sem internet: último preço da loja guardado vence os reais');

  const partial = fakePurchases();
  partial.getProducts = async () => ({ products: [{ identifier: 'impostor_completo', priceString: '' }, { identifier: 'impostor_completo_promo', priceString: '4,99 €' }] });
  const mix = mk(partial, mem(), true);
  await mix.start();
  eq([mix.price(), mix.fullPrice()], ['4,99 €', ''], 'loja respondeu pela metade: não completa com R$');
}

// Banner: só quando pedido, esconde e volta sem pedir outro anúncio; some com a compra e para menor que ficou mais restrito.
{
  const ad = fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true } });
  ad.showBanner = async (o) => { ad.log.push(`banner:${o.adId}:${o.position}:npa=${o.npa}`); };
  ad.hideBanner = async () => { ad.log.push('hideBanner'); };
  ad.resumeBanner = async () => { ad.log.push('resumeBanner'); };
  ad.removeBanner = async () => { ad.log.push('removeBanner'); };
  const heights = [];
  const events = [];
  const st = SETTINGS(); st.admob.test.banner = 'teste-ban';
  const lis = new Map();
  ad.addListener = async (n, f) => { lis.set(n, f); return { remove: async () => {} }; };
  const m = createMonetize({ native: () => true, plugins: () => ({ AdMob: ad, Purchases: fakePurchases() }), getConfig: () => CFG, storage: mem(), settings: st,
    age: () => '13a17', onBanner: (h) => heights.push(h), track: (e) => events.push(e) });
  await m.start();
  await m.banner(true);
  await m.banner(true);
  await m.banner(false);
  await m.banner(true);
  eq(ad.log.filter((x) => /anner/.test(x)), ['banner:teste-ban:BOTTOM_CENTER:npa=true', 'hideBanner', 'resumeBanner'], 'mostra uma vez, esconde e volta; menor recebe não personalizado');
  eq(events.filter((e) => e === 'ad_banner').length, 0, 'sem impressão, sem evento');
  lis.get('bannerAdImpression')(); lis.get('bannerAdImpression')();
  eq(events.filter((e) => e === 'ad_banner').length, 1, 'evento do banner na impressão, uma vez por sessão');
  lis.get('bannerAdSizeChanged')({ width: 360, height: 60 });
  eq(heights.at(-1), 60, 'altura do banner vai pra página');
  await m.buy();
  await m.banner(true);
  ok(ad.log.at(-1) === 'removeBanner' && heights.at(-1) === 0, 'comprou: banner removido e não volta');

  // Sem bloco de banner (pacote da loja até o Lucas criar o bloco): nunca mostra.
  const ad2 = fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true } });
  ad2.showBanner = async () => { ad2.log.push('showBanner'); };
  const st2 = SETTINGS(); st2.admob.test.banner = '';
  const m2 = createMonetize({ native: () => true, plugins: () => ({ AdMob: ad2 }), getConfig: () => CFG, storage: mem(), settings: st2 });
  await m2.start();
  await m2.banner(true);
  ok(!ad2.log.includes('showBanner'), 'sem ID de banner, sem banner');

  // No navegador: nada.
  const web = createMonetize({ native: () => false, plugins: () => ({ AdMob: ad2 }), getConfig: () => CFG, storage: mem(), settings: st });
  await web.banner(true);
  ok(!web.locked('cat', 'ideias'), 'site: nada trancado');
}

// Lembrete da compra: uma vez, depois do 2º intersticial da sessão.
{
  const ad = fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true } });
  const m = createMonetize({ native: () => true, plugins: () => ({ AdMob: ad, Purchases: fakePurchases() }), getConfig: () => CFG, storage: mem(), settings: SETTINGS() });
  await m.start();
  const nudges = [];
  for (let n = 1; n <= 8; n += 1) { await m.beforeRound('qr'); nudges.push(m.takeNudge()); }
  eq(nudges.map((x, i) => (x ? i + 1 : 0)).filter(Boolean), [5], 'lembra antes da 5ª rodada (2º anúncio), só uma vez');
}

// Quem já comprou: restaurar acha, e o consentimento de anúncio nem aparece.
{
  const ad = fakeAdMob();
  const store = mem();
  const m = createMonetize({ native: () => true, plugins: () => ({ AdMob: ad, Purchases: fakePurchases({ owned: true }) }), getConfig: () => CFG, storage: store, settings: SETTINGS() });
  await m.start();
  ok(m.isPremium(), 'compra antiga reconhecida');
  eq(ad.log, [], 'sem consentimento nem anúncio pra quem comprou');
  eq(await m.restore(), 'ok', 'restaurar acha a compra');
  const again = createMonetize({ native: () => true, plugins: () => ({}), getConfig: () => CFG, storage: store, settings: SETTINGS() });
  ok(again.isPremium(), 'compra lembrada sem internet');
}

// Vídeo que não veio: "sem vídeo agora" (código 3) não é falta de internet; erro de rede (código 2) é.
{
  const failing = (code) => {
    const ad = fakeAdMob();
    ad.prepareRewardVideoAd = async () => { const e = new Error('falhou'); e.code = code; throw e; };
    return ad;
  };
  const events = [];
  const noFill = createMonetize({ native: () => true, plugins: () => ({ AdMob: failing('3') }), getConfig: () => CFG, storage: mem(), settings: SETTINGS(), track: (e, p) => events.push([e, p]) });
  await noFill.start();
  eq(await noFill.watchForQr(), 'unavailable', 'sem vídeo pra mandar: não culpa a internet');
  ok(events.some(([e, p]) => e === 'ad_reward_fail' && p.code === '3' && p.offline === false), 'evento com o código do erro');
  const net = createMonetize({ native: () => true, plugins: () => ({ AdMob: failing('2') }), getConfig: () => CFG, storage: mem(), settings: SETTINGS() });
  await net.start();
  eq(await net.watchForQr(), 'offline', 'erro de rede: sem internet');

  // Código 2 na exibição não é rede.
  const showFail = fakeAdMob();
  showFail.showRewardVideoAd = async () => { const e = new Error('não estava pronto'); e.code = '2'; throw e; };
  const ev2 = [];
  const sf = createMonetize({ native: () => true, plugins: () => ({ AdMob: showFail }), getConfig: () => CFG, storage: mem(), settings: SETTINGS(), track: (e, p) => ev2.push([e, p]) });
  await sf.start();
  eq(await sf.watchForQr(), 'unavailable', 'erro na exibição: não culpa a internet');
  ok(ev2.some(([e, p]) => e === 'ad_reward_fail' && p.stage === 'show'), 'evento diz que foi na exibição');

  // Consentimento negado: AdMob não sobe, e o evento diz o motivo.
  const denied = fakeAdMob({ consent: { status: 'OBTAINED', canRequestAds: false } });
  const ev3 = [];
  const dn = createMonetize({ native: () => true, plugins: () => ({ AdMob: denied }), getConfig: () => CFG, storage: mem(), settings: SETTINGS(), track: (e, p) => ev3.push([e, p]) });
  await dn.start();
  eq(await dn.watchForQr(), 'unavailable', 'sem consentimento: sem vídeo');
  ok(ev3.some(([e, p]) => e === 'ad_reward_fail' && p.code === 'consent' && p.stage === 'start'), 'evento com o motivo do consentimento');
}

// Cancelamentos e falhas não travam nada.
{
  const m = createMonetize({ native: () => true, plugins: () => ({ AdMob: fakeAdMob({ rewardCancels: true }), Purchases: fakePurchases({ cancel: true }) }), getConfig: () => CFG, storage: mem(), settings: SETTINGS() });
  await m.start();
  eq(await m.watchForQr(), 'cancelled', 'fechou o vídeo antes do fim');
  ok(m.qrLocked(6), 'continua no limite');
  eq(await m.buy(), 'cancelled', 'desistiu da compra');
  ok(!m.isPremium(), 'sem compra');
  eq(await m.restore(), 'none', 'restaurar sem compra');
}
{
  // Sem chave da RevenueCat (hoje): sem botão de compra, anúncio segue funcionando.
  const ad = fakeAdMob({ consent: { status: 'NOT_REQUIRED', isConsentFormAvailable: false, canRequestAds: true } });
  const m = createMonetize({ native: () => true, plugins: () => ({ AdMob: ad }), getConfig: () => CFG, storage: mem(), settings: SETTINGS('') });
  await m.start();
  ok(!m.canBuy(), 'sem chave, sem compra');
  eq(await m.buy(), 'unavailable', 'comprar sem loja avisa');
  eq(ad.log.slice(0, 2), ['consentInfo', 'init:true'], 'sem formulário quando não precisa');
  ok(await m.adChoices(), 'opções de anúncios abrem');
}
{
  // Consentimento negado: nenhum anúncio é pedido.
  const ad = fakeAdMob({ consent: { status: 'REQUIRED', isConsentFormAvailable: false, canRequestAds: false } });
  const m = createMonetize({ native: () => true, plugins: () => ({ AdMob: ad }), getConfig: () => CFG, storage: mem(), settings: SETTINGS('') });
  await m.start();
  for (let i = 0; i < 4; i += 1) await m.beforeRound('qr');
  ok(!ad.log.includes('interstitial') && !ad.log.some((x) => x.startsWith('init')), 'sem consentimento, sem AdMob');
  // Plugin que explode: a rodada segue.
  const broken = createMonetize({ native: () => true, plugins: () => ({ AdMob: { requestConsentInfo: async () => { throw new Error('x'); } } }), getConfig: () => CFG, storage: mem(), settings: SETTINGS('') });
  await broken.start();
  ok(!(await broken.beforeRound('qr')), 'plugin com erro não trava');
}

// O anúncio de verdade só avisa que fechou por evento: a rodada espera esse aviso.
{
  const ad = fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true }, events: true });
  const m = createMonetize({ native: () => true, plugins: () => ({ AdMob: ad }), getConfig: () => CFG, storage: mem(), settings: SETTINGS('') });
  await m.start();
  await m.beforeRound('qr'); await m.beforeRound('qr');
  let done = false;
  const p = m.beforeRound('qr').then((r) => { done = r; });
  await tick();
  ok(ad.log.includes('interstitial') && done === false, 'anúncio aberto: a rodada ainda não começou');
  ad.fire('interstitialAdDismissed');
  await p;
  ok(done === true, 'fechou o anúncio: a rodada começa');
  eq((ad.listeners.get('interstitialAdDismissed') || []).length, 0, 'ouvintes removidos');

  // Vídeo com prêmio: o prêmio chega com o vídeo ainda aberto; espera fechar, e a rodada seguinte não ganha intersticial.
  let res = null;
  const v = m.watchForQr().then((r) => { res = r; });
  await tick();
  ok(ad.log.includes('rewarded') && res === null, 'prêmio ganho, vídeo ainda na tela');
  ad.fire('onRewardedVideoAdDismissed');
  await v;
  eq(res, 'ok', 'vídeo fechado libera');
  await m.beforeRound('qr'); //  4ª: não teria anúncio de qualquer jeito
  const before = ad.log.filter((x) => x === 'interstitial').length;
  const p5 = m.beforeRound('qr'); //  5ª
  await tick(); ad.fire('interstitialAdDismissed');
  const shown = await p5;
  ok(shown && ad.log.filter((x) => x === 'interstitial').length === before + 1, 'ritmo normal volta depois');
}
{
  // Rodada logo depois do vídeo não ganha intersticial por cima.
  const ad = fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true } });
  const m = createMonetize({ native: () => true, plugins: () => ({ AdMob: ad }), getConfig: () => CFG, storage: mem(), settings: SETTINGS('') });
  await m.start();
  await m.beforeRound('qr'); await m.beforeRound('qr');
  eq(await m.watchForQr(), 'ok', 'vídeo');
  ok(!(await m.beforeRound('qr')), 'a 3ª rodada, liberada pelo vídeo, fica sem intersticial');
}
{
  // Produto já comprado: restaura em vez de dar erro.
  const m = createMonetize({ native: () => true, plugins: () => ({ Purchases: fakePurchasesOwnedError() }), getConfig: () => CFG, storage: mem(), settings: SETTINGS() });
  await m.start();
  eq(await m.buy(), 'ok', 'já comprado vira restaurar');
  ok(m.isPremium(), 'liberado');
}
{
  // Botão "Opções de anúncios" só quando o Google pede.
  const pede = createMonetize({ native: () => true, plugins: () => ({ AdMob: fakeAdMob({ consent: { status: 'OBTAINED', canRequestAds: true, privacyOptionsRequirementStatus: 'REQUIRED' } }) }), getConfig: () => CFG, storage: mem(), settings: SETTINGS('') });
  await pede.start();
  ok(pede.needsAdChoices(), 'Europa: mostra opções de anúncios');
  const naoPede = createMonetize({ native: () => true, plugins: () => ({ AdMob: fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED' } }) }), getConfig: () => CFG, storage: mem(), settings: SETTINGS('') });
  await naoPede.start();
  ok(!naoPede.needsAdChoices(), 'Brasil: sem o botão');
}

{
  // Faixa de idade (ECA Digital): menor ou sem resposta recebe só anúncio não personalizado e marcado.
  eq(adAudience(null), { npa: true, tagForUnderAgeOfConsent: true, tagForChildDirectedTreatment: false, maxAdContentRating: 'Teen' }, 'sem resposta conta como menor');
  eq(adAudience('13a17').npa, true, '13 a 17: não personalizado');
  eq(adAudience('menos13'), { npa: true, tagForUnderAgeOfConsent: true, tagForChildDirectedTreatment: true, maxAdContentRating: 'General' }, 'menos de 13: público infantil');
  eq(adAudience('18mais'), { npa: false, tagForUnderAgeOfConsent: false, tagForChildDirectedTreatment: false, maxAdContentRating: undefined }, 'adulto: sem marcação');
  for (const [age, npa, under] of [['13a17', true, true], ['18mais', false, false], [null, true, true]]) {
    const seen = { consent: null, init: null, prep: [] };
    const ad = fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true } });
    const rc = ad.requestConsentInfo; ad.requestConsentInfo = async (o) => { seen.consent = o; return rc(o); };
    const ini = ad.initialize; ad.initialize = async (o) => { seen.init = o; return ini(o); };
    const pi = ad.prepareInterstitial; ad.prepareInterstitial = async (o) => { seen.prep.push(o); return pi(o); };
    const pr = ad.prepareRewardVideoAd; ad.prepareRewardVideoAd = async (o) => { seen.prep.push(o); return pr(o); };
    const m = createMonetize({ native: () => true, plugins: () => ({ AdMob: ad }), getConfig: () => CFG, storage: mem(), settings: SETTINGS(''), age: () => age });
    await m.start();
    await m.watchForQr();
    eq(seen.consent?.tagForUnderAgeOfConsent, under, `consentimento marca menor (${age})`);
    eq(seen.init?.tagForUnderAgeOfConsent, under, `AdMob iniciado com a marcação de menor (${age})`);
    ok(seen.prep.length >= 2 && seen.prep.every((o) => o.npa === npa), `todo pedido de anúncio com npa=${npa} (${age})`);
  }
}

// Faixa trocada no meio da sessão: mais restrita pausa os anúncios até reabrir; menos restrita só prepara de novo.
{
  let age = '18mais';
  const ad = fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true } });
  const m = createMonetize({ native: () => true, plugins: () => ({ AdMob: ad }), getConfig: () => CFG, storage: mem(), settings: SETTINGS(''), age: () => age });
  await m.start();
  age = '13a17';
  eq(m.ageChanged(), true, 'de adulto pra 13 a 17: anúncios pausam');
  eq(await m.watchForQr(), 'unavailable', 'sem vídeo depois de ficar mais restrito');
  let shown = false;
  for (let i = 0; i < 10; i++) if (await m.beforeRound('qr')) shown = true;
  eq(shown, false, 'sem intersticial depois de ficar mais restrito');

  let age2 = '13a17';
  const ad2 = fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true } });
  const preps = [];
  const pi = ad2.prepareInterstitial; ad2.prepareInterstitial = async (o) => { preps.push(o); return pi(o); };
  const m2 = createMonetize({ native: () => true, plugins: () => ({ AdMob: ad2 }), getConfig: () => CFG, storage: mem(), settings: SETTINGS(''), age: () => age2 });
  await m2.start();
  age2 = '18mais';
  eq(m2.ageChanged(), false, 'de 13 a 17 pra adulto: anúncios seguem');
  eq(preps.at(-1)?.npa, false, 'intersticial preparado de novo com a faixa nova');
}

// Convidado no app: anúncio só no intervalo do anfitrião (brk), depois de jogar a rodada anterior ao vivo, com ads: true.
{
  const st = (n, phase, extra = {}) => ({ round: { n, phase, participants: ['eu', 'b'] }, ads: true, ...extra });
  const g = createGuestAdTracker();
  eq(g.onState(st(1, 'playing'), 'eu'), null, 'rodada jogando: nada');
  eq(g.onState(st(1, 'voting'), 'eu'), null, 'votação: nada');
  eq(g.onState(st(1, 'reveal'), 'eu'), null, 'revelação sem intervalo do anfitrião: nada');
  eq(g.onState(st(1, 'playing', { brk: 2 }), 'eu'), null, 'intervalo só conta na revelação');
  eq(g.onState(st(1, 'reveal', { brk: 3 }), 'eu'), null, 'intervalo que não é da próxima rodada: nada');
  eq(g.onState(st(1, 'reveal', { brk: 2 }), 'eu'), 2, 'intervalo do anfitrião depois de rodada vista ao vivo: anúncio');
  eq(g.onState(st(1, 'reveal', { brk: 2 }), 'eu'), null, 'uma chance só por intervalo');
  eq(g.onState(st(2, 'reveal', { brk: 3 }), 'eu'), null, 'revelação sem ter visto a rodada (reconexão): nada');
  eq(g.onState(st(3, 'choosing'), 'eu'), null, 'juiz escolhendo: nada');
  eq(g.onState(st(3, 'reveal', { ads: undefined, brk: 4 }), 'eu'), null, 'anfitrião com o Completo, no navegador ou versão antiga: nada');
  eq(g.onState(st(4, 'playing'), 'eu'), null, 'rodada 4 começa');
  eq(g.onState(st(4, 'reveal', { closed: true, brk: 5 }), 'eu'), null, 'sala encerrada: nada');
  eq(g.onState(st(5, 'playing'), 'eu'), null, 'rodada 5 começa');
  eq(g.onState(st(5, 'reveal', { kicked: ['eu'], brk: 6 }), 'eu'), null, 'tirado da sala: nada');
  eq(g.onState({ round: { n: 6, phase: 'playing', participants: ['b'] }, ads: true }, 'eu'), null, 'fora da rodada');
  eq(g.onState({ round: { n: 6, phase: 'reveal', participants: ['b'] }, ads: true, brk: 7 }, 'eu'), null, 'intervalo depois de rodada que não jogou: nada');
  eq(g.onState(st(7, 'playing'), null), null, 'sem ter entrado: nada');
  eq(g.onState(st(8, 'playing'), 'eu'), null, 'rodada 8 começa');
  eq(g.onState(st(8, 'reveal', { brk: 9 }), 'eu'), 9, 'outro intervalo mais tarde: anúncio de novo');
  eq(g.played(), 5, 'conta as rodadas jogadas ao vivo (1, 3, 4, 5 e 8)');
  ok(g.reveals() >= 3, 'conta as revelações que o convidado jogou (convite pra baixar)');
  g.reset();
  eq(g.reveals(), 0, 'sala nova zera a contagem');
  eq(g.onState(st(8, 'reveal', { brk: 9 }), 'eu'), null, 'depois de entrar de novo, intervalo sem ver a rodada: nada');
}

// Convidado no intervalo do anfitrião: vê o intersticial depois das rodadas livres; com o Completo, nunca.
{
  const ad = fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true } });
  const m = createMonetize({ native: () => true, plugins: () => ({ AdMob: ad }), getConfig: () => CFG, storage: mem(), settings: SETTINGS() });
  await m.start();
  eq(await m.beforeRound('qr_player', { guest: true, atBreak: true, played: 1 }), false, 'convidado que só jogou 1 rodada: sem anúncio');
  eq(await m.beforeRound('qr_player', { guest: true, atBreak: true, played: 2 }), true, 'intervalo do anfitrião depois de 2 rodadas: convidado vê o dele');
  const p = fakePurchases({ owned: true });
  const m2 = createMonetize({ native: () => true, plugins: () => ({ AdMob: fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true } }), Purchases: p }), getConfig: () => CFG, storage: mem(), settings: SETTINGS() });
  await m2.start();
  eq(await m2.beforeRound('qr_player', { guest: true, atBreak: true, played: 5 }), false, 'convidado com o Completo: sem anúncio');
}

// onShow do anfitrião: só é chamado quando o anúncio abriu de verdade.
{
  const ad = fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true } });
  const m = createMonetize({ native: () => true, plugins: () => ({ AdMob: ad }), getConfig: () => CFG, storage: mem(), settings: SETTINGS() });
  await m.start();
  let calls = 0;
  let shown = 0;
  for (let i = 0; i < 6; i += 1) if (await m.beforeRound('qr', { onShow: () => { calls += 1; } })) shown += 1;
  eq(calls, shown, 'avisa a roda uma vez por anúncio mostrado');
  ok(shown >= 1, 'houve anúncio nas 6 rodadas');
  const bad = fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true } });
  bad.showInterstitial = async () => { throw new Error('no fill'); };
  const m2 = createMonetize({ native: () => true, plugins: () => ({ AdMob: bad }), getConfig: () => CFG, storage: mem(), settings: SETTINGS() });
  await m2.start();
  let badCalls = 0;
  for (let i = 0; i < 6; i += 1) await m2.beforeRound('qr', { onShow: () => { badCalls += 1; } });
  eq(badCalls, 0, 'sem anúncio pra mostrar (sem estoque): a roda não entra em intervalo');

  // Com eventos do plugin: avisa só quando o anúncio abriu; falha por evento não avisa.
  const ev = fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true }, events: true });
  let evFail = false;
  ev.showInterstitial = async () => {
    setTimeout(() => {
      if (evFail) ev.fire('interstitialAdFailedToShow');
      else { ev.fire('interstitialAdShowed'); ev.fire('interstitialAdDismissed'); }
    }, 5);
  };
  const m3 = createMonetize({ native: () => true, plugins: () => ({ AdMob: ev }), getConfig: () => CFG, storage: mem(), settings: SETTINGS() });
  await m3.start();
  let evCalls = 0;
  let evShown = 0;
  for (let i = 0; i < 6; i += 1) if (await m3.beforeRound('qr', { onShow: () => { evCalls += 1; } })) evShown += 1;
  ok(evShown >= 1 && evCalls === evShown, 'anúncio aberto pelo evento: avisa a roda uma vez por anúncio');
  evFail = true;
  const before = evCalls;
  for (let i = 0; i < 6; i += 1) await m3.beforeRound('qr', { onShow: () => { evCalls += 1; } });
  eq(evCalls, before, 'anúncio que falhou ao abrir (evento): a roda não entra em intervalo');
}

// Idade trocada pra mais restrita enquanto o AdMob inicializa: anúncios pausados até reabrir.
{
  let age = '18mais';
  const ad = fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true } });
  const init = ad.initialize;
  ad.initialize = async (o) => { age = 'menos13'; return init(o); };
  const m = createMonetize({ native: () => true, plugins: () => ({ AdMob: ad }), getConfig: () => CFG, storage: mem(), settings: SETTINGS(''), age: () => age });
  await m.start();
  let shown = false;
  for (let i = 0; i < 10; i++) if (await m.beforeRound('qr')) shown = true;
  eq(shown, false, 'idade mudou no meio do initialize: sem intersticial');
  eq(await m.watchForQr(), 'unavailable', 'idade mudou no meio do initialize: sem vídeo');
}

// Pagamento pendente na loja (código 20): não é falha; quando compensa, refresh ativa o Completo.
{
  const p = fakePurchases();
  let paid = false;
  p.purchaseStoreProduct = async () => { const e = new Error('payment pending'); e.code = '20'; throw e; };
  const gci = p.getCustomerInfo;
  p.getCustomerInfo = async () => (paid ? { customerInfo: { entitlements: { active: { completo: { isActive: true } } } } } : gci());
  const ad = fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true } });
  const m = createMonetize({ native: () => true, plugins: () => ({ AdMob: ad, Purchases: p }), getConfig: () => CFG, storage: mem(), settings: SETTINGS() });
  await m.start();
  eq(await m.buy('menu'), 'pending', 'pagamento pendente: avisa que está em análise');
  eq(m.isPremium(), false, 'pendente ainda não libera');
  eq(await m.refresh(), false, 'ainda pendente: nada muda');
  paid = true;
  eq(await m.refresh(), true, 'pagamento compensou: Completo ativo ao voltar pro app');
  eq(m.isPremium(), true, 'Completo ativo');
  eq(await m.refresh(), false, 'com o Completo, refresh não faz nada');
}

// Duas conferências juntas (app voltando pra frente duas vezes) contam uma só.
{
  const p = fakePurchases();
  let paid = false;
  const gci = p.getCustomerInfo;
  p.getCustomerInfo = async () => { await tick(); return paid ? { customerInfo: { entitlements: { active: { completo: { isActive: true } } } } } : gci(); };
  const m = createMonetize({ native: () => true, plugins: () => ({ AdMob: fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true } }), Purchases: p }), getConfig: () => CFG, storage: mem(), settings: SETTINGS() });
  await m.start();
  paid = true;
  let asks = 0;
  const g2 = p.getCustomerInfo;
  p.getCustomerInfo = async () => { asks += 1; return g2(); };
  const both = await Promise.all([m.refresh(), m.refresh()]);
  eq(both, [true, true], 'as duas chamadas recebem a mesma resposta');
  eq(asks, 1, 'a loja é consultada uma vez só');
  eq(m.isPremium(), true, 'Completo ativo');
}

// Convidado não gasta o pulo do vídeo nem conta pro lembrete de compra do anfitrião.
{
  const ad = fakeAdMob({ consent: { status: 'NOT_REQUIRED', canRequestAds: true } });
  const m = createMonetize({ native: () => true, plugins: () => ({ AdMob: ad, Purchases: fakePurchases() }), getConfig: () => CFG, storage: mem(), settings: SETTINGS() });
  await m.start();
  let shown = 0;
  for (let n = 1; n <= 8; n += 1) if (await m.beforeRound('qr_player', { guest: true })) shown += 1;
  ok(shown >= 2, 'convidado vê o intersticial no mesmo ritmo');
  eq(m.takeNudge(), false, 'anúncios vistos como convidado não puxam o lembrete de compra');
}


// Correções do QA do teste fechado: aviso da loja, primeira abertura e pagamento sem direito.
{
  const cfg = {};
  const rc = fakePurchases();
  let listener = null;
  let synced = 0;
  rc.addCustomerInfoUpdateListener = async (cb) => { listener = cb; return 'id'; };
  rc.syncPurchases = async () => { synced += 1; };
  const changes = [];
  const store1 = mem();
  const m = createMonetize({ native: () => true, plugins: () => ({ Purchases: rc }), getConfig: () => cfg, storage: store1, settings: SETTINGS(), onPremium: (on) => changes.push(on) });
  await m.start();
  ok(typeof listener === 'function', 'a loja avisa sozinha quando a compra muda');
  eq(synced, 1, 'primeira abertura sincroniza as compras da conta, sem tela');
  listener({ entitlements: { active: { completo: { isActive: true } } } });
  ok(m.isPremium(), 'Pix que compensou libera pelo aviso da loja');
  eq(changes, [true], 'a tela é avisada uma vez');
  listener({ entitlements: { active: {} } });
  ok(!m.isPremium(), 'reembolso pelo aviso tira o Completo');
  const m2 = createMonetize({ native: () => true, plugins: () => ({ Purchases: rc }), getConfig: () => cfg, storage: store1, settings: SETTINGS() });
  await m2.start();
  eq(synced, 1, 'a sincronização sem tela acontece uma vez só por instalação');

  const rc3 = fakePurchases();
  rc3.purchaseStoreProduct = async ({ product }) => ({ customerInfo: { entitlements: { active: {} }, allPurchasedProductIdentifiers: [product.identifier] } });
  const m3 = createMonetize({ native: () => true, plugins: () => ({ Purchases: rc3 }), getConfig: () => cfg, storage: mem(), settings: SETTINGS() });
  await m3.start();
  eq(await m3.buy('menu'), 'paid', 'pagou e o direito não veio: avisa que o pagamento chegou, não "sem conexão"');
}

console.log(`monetize: ${checks} checagens. Tudo certo.`);
