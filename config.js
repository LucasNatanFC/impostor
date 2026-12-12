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
// roda em localhost). Provisório: muda quando o site for para a organização
// jubartgames ou para um domínio próprio. Troque aqui, no AndroidManifest.xml e
// nos arquivos de well-known/ (veja README, "App nativo").
export const SITE_URL = 'https://lucasnatanfc.github.io/impostor/';

// Versão do jogo que vai junto nos eventos de uso. Suba a cada versão nas lojas.
export const APP_VERSION = '1.0.0';

// Anúncios (AdMob) e compra única (RevenueCat), só no app nativo.
// testing: true usa só os anúncios de teste do Google. Nunca toque no próprio anúncio real:
// a conta do AdMob pode ser suspensa. Os IDs reais e a chave da RevenueCat são públicos
// (vão dentro do app), mas só entram quando o Lucas passar.
// O ID do aplicativo AdMob fica em android/app/src/main/res/values/strings.xml (admob_app_id).
export const MONETIZE = {
  admob: {
    testing: true,
    // Blocos de teste do Google para Android (sempre devolvem anúncio de teste).
    test: {
      interstitial: 'ca-app-pub-3940256099942544/1033173712',
      rewarded: 'ca-app-pub-3940256099942544/5224354917',
    },
    // Blocos reais do AdMob do Lucas: preencher quando ele passar e trocar testing para false.
    live: { interstitial: '', rewarded: '' },
  },
  revenuecat: {
    androidKey: '', // chave pública do app Android na RevenueCat (goog_...). Vazia: sem compra.
    product: 'impostor_completo', // produto não consumível na Play Console
    entitlement: 'completo', //      direito que a compra libera na RevenueCat
  },
};
