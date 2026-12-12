// Configuração pública do app. Tudo aqui vai para o celular de qualquer jogador,
// então só entra o que pode ser público: nunca chave secreta, senha ou keystore.

// Projeto Supabase (tempo real e, depois, eventos e configuração remota).
// A chave é a publicável (sb_publishable_...), feita para ficar no app.
// Deixe url ou key vazios para usar só os brokers MQTT.
export const SUPABASE = {
  url: 'https://ehrananmelgjqtsuqyam.supabase.co',
  key: 'sb_publishable_STZQUzq_7FjKJSFp7mG4YQ_wL1wfpOt',
};

// Endereço público do jogo, usado nos convites feitos dentro do app (lá a página
// roda em localhost). Quando o domínio do convite existir, troque aqui e nos
// arquivos de .well-known (veja README, "App nativo").
export const SITE_URL = 'https://lucasnatanfc.github.io/Impostor/';

// Versão do jogo que vai junto nos eventos de uso. Suba a cada versão nas lojas.
export const APP_VERSION = '1.0.0';
