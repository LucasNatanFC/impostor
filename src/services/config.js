// @ts-check
// Configuração pública do app. Tudo aqui vai para o celular de qualquer jogador,
// então só entra o que pode ser público: nunca chave secreta, senha ou keystore.

// Projeto Supabase só do Impostor (tempo real, eventos e configuração remota).
// As tabelas estão em supabase/migrations.
// A chave é a publicável (sb_publishable_...), feita para ficar no app.
// Deixe url ou key vazios para usar só os brokers MQTT.
export const SUPABASE = {
  url: 'https://stngmzknzwbwqlrkajti.supabase.co',
  key: 'sb_publishable_qniLeE1c-4eR5oqCfZZLeA_av-zJEbV',
};

// Endereço público do jogo, usado nos convites feitos dentro do app (lá a página
// roda em localhost). Firebase Hosting do projeto migue-impostor (15/12/2026), publicado
// pelo workflow site.yml a partir de tools/build-site.mjs. Troque aqui, no AndroidManifest.xml
// e nos arquivos de well-known/ (veja well-known/LEIA.md).
export const SITE_URL = 'https://migue-impostor.web.app/';

// Página do Migué na Google Play. O site do convite mostra o link só a convidados
// no navegador do Android (o app ainda não tem versão de iPhone). Só funciona para
// todo mundo depois que o app for publicado na loja.
export const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.jubart.impostor';

// Versão do jogo: fonte única. Vai nos eventos de uso e vira o versionName do Android
// (build.gradle lê daqui). package.json e o projeto do iOS são conferidos por tests/versao.mjs.
// Suba a cada versão nas lojas.
export const APP_VERSION = '1.0.0';

// Anúncios (AdMob) e compra única (RevenueCat), só no app nativo.
// testing: true usa só os anúncios de teste do Google. Nunca toque no próprio anúncio real:
// a conta do AdMob pode ser suspensa. Os IDs reais e a chave da RevenueCat são públicos
// (vão dentro do app). A chave secreta da RevenueCat nunca entra aqui.
// O ID do aplicativo AdMob fica em android/app/src/main/res/values/strings.xml (admob_app_id).
export const MONETIZE = {
  admob: {
    testing: true,
    // Blocos de teste do Google para Android (sempre devolvem anúncio de teste).
    test: {
      interstitial: 'ca-app-pub-3940256099942544/1033173712',
      rewarded: 'ca-app-pub-3940256099942544/5224354917',
      banner: 'ca-app-pub-3940256099942544/9214589741', // banner adaptativo de teste
    },
    // Blocos reais do AdMob do Lucas (app Migué). Só entram com testing: false, no pacote da loja.
    // Enquanto testing for true, o app mostra só anúncio de teste: clicar no próprio anúncio real
    // pode suspender a conta do AdMob.
    live: {
      interstitial: 'ca-app-pub-2964696306979218/7301901677', // "Entre Partidas"
      rewarded: 'ca-app-pub-2964696306979218/7084465165', // "Liberar sala"
      banner: 'ca-app-pub-2964696306979218/7718271435', // banner da configuração e da sala
    },
  },
  revenuecat: {
    androidKey: 'goog_YCSRrFvHBTVHsQDBkRRqpleHSQU', // chave pública do app Android na RevenueCat. Vazia: sem compra.
    product: 'impostor_completo', // produto não consumível na Play Console, preço cheio (R$ 19,90)
    // Mesmo Migué Completo com preço de promoção (R$ 9,90), vendido só dentro da janela de promoção
    // (app_config.offer.promo_until). A Play não faz promoção de produto no app pela RevenueCat,
    // então são dois produtos que liberam o mesmo direito.
    promoProduct: 'impostor_completo_promo',
    entitlement: 'Completo', //      direito que a compra libera na RevenueCat (com C maiúsculo, como foi criado)
  },
};
