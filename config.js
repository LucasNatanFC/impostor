// Configuração pública do app. Tudo aqui vai para o celular de qualquer jogador,
// então só entra o que pode ser público: nunca chave secreta, senha ou keystore.

// Projeto Supabase (tempo real e, depois, eventos e configuração remota).
// A chave é a publicável (sb_publishable_...), feita para ficar no app.
// Deixe url ou key vazios para usar só os brokers MQTT.
export const SUPABASE = {
  url: 'https://ehrananmelgjqtsuqyam.supabase.co',
  key: 'sb_publishable_STZQUzq_7FjKJSFp7mG4YQ_wL1wfpOt',
};
