// MQTT do Node para os testes, sempre pelo WebSocket nativo do Node, o mesmo caminho do navegador.
// No Node 26 o caminho padrão do MQTT.js no Node (pacote ws) não completa a conexão: "connack timeout".
import mqtt from 'mqtt';

export const connect = (url, opts = {}) => mqtt.connect(url, { forceNativeWebSocket: true, ...opts });
export default { ...mqtt, connect };
