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
