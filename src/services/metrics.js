// Eventos de uso (tabela app_events) e configuração remota (tabela app_config) no Supabase.
// Só a chave publicável: a tabela de eventos aceita inserir e mais nada, a de configuração
// só deixa ler. Sem dado pessoal: nada de nome, palavra, e-mail ou localização; o aparelho
// é um número aleatório (install_id) que só serve pra contar quem volta.
//
// Nada aqui pode travar o jogo: sem internet, os eventos esperam na fila e a
// configuração usa a última que chegou ou os valores padrão.

export const DEFAULT_CONFIG = Object.freeze({
  qr_free_max_players: 5,
  ad_interstitial: Object.freeze({ skip_first_rounds: 2, every_n_rounds: 2 }),
  price_brl: 7.9,
  // Convite "Baixar o Migué" pro convidado no navegador: só quando o app estiver aberto a todos na Play
  // (no teste fechado, quem não é testador cai em "item não encontrado"). Liga com play_public = true.
  play_public: false,
});

const INSTALL_KEY = 'impostor:install';
const QUEUE_KEY = 'impostor:eventos';
const CONFIG_KEY = 'impostor:config';
const OFF_KEY = 'impostor:sem-metricas';
const MAX_QUEUE = 200;
const BATCH = 25;

const EVENT_RE = /^[a-z][a-z0-9_]{0,39}$/;
const PROP_RE = /^[a-z][a-z0-9_]{0,30}$/;

// Só números, sim/não e textos curtos; no máximo 12 propriedades.
export function cleanProps(props) {
  const out = {};
  if (!props || typeof props !== 'object') return out;
  for (const [k, v] of Object.entries(props).slice(0, 12)) {
    if (!PROP_RE.test(k)) continue;
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string') out[k] = v.slice(0, 60);
  }
  return out;
}

// Junta o que veio da tabela com os padrões, aceitando só chaves conhecidas e do tipo certo.
export function mergeConfig(rows) {
  const cfg = { ...DEFAULT_CONFIG, ad_interstitial: { ...DEFAULT_CONFIG.ad_interstitial } };
  if (!Array.isArray(rows)) return cfg;
  for (const row of rows) {
    const { key, value } = row || {};
    if (key === 'qr_free_max_players' && Number.isInteger(value) && value >= 3 && value <= 50) cfg.qr_free_max_players = value;
    if (key === 'play_public' && typeof value === 'boolean') cfg.play_public = value;
    if (key === 'price_brl' && typeof value === 'number' && value > 0 && value < 1000) cfg.price_brl = value;
    // Oferta do Migué Completo e o que fica no grátis: monetize.js valida cada campo por dentro.
    if ((key === 'offer' || key === 'free_tier') && value && typeof value === 'object' && !Array.isArray(value)) cfg[key] = value;
    if (key === 'ad_interstitial' && value && typeof value === 'object') {
      for (const k of ['skip_first_rounds', 'every_n_rounds']) {
        if (Number.isInteger(value[k]) && value[k] >= 0 && value[k] <= 100) cfg.ad_interstitial[k] = value[k];
      }
    }
  }
  return cfg;
}

const uuid = () => {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

// Em modo privado ou num quadro isolado, só tocar no localStorage já pode dar erro.
function safeStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

export function createMetrics({
  url, key, platform = 'web', version = '0', storage = safeStorage(),
  fetch: doFetch = globalThis.fetch?.bind(globalThis), flushMs = 3000, now = () => Date.now(),
  blocked = () => false, // ex.: quem respondeu menos de 13 anos não manda estatística
} = {}) {
  const enabled = !!(url && key && doFetch);
  const get = (k) => { try { return JSON.parse(storage?.getItem(k)); } catch { return null; } };
  const set = (k, v) => { try { storage?.setItem(k, JSON.stringify(v)); } catch { /* cheio ou bloqueado */ } };

  let installId = get(INSTALL_KEY);
  if (typeof installId !== 'string' || !/^[0-9a-f-]{36}$/.test(installId)) {
    installId = uuid();
    set(INSTALL_KEY, installId);
  }
  let queue = Array.isArray(get(QUEUE_KEY)) ? get(QUEUE_KEY).slice(-MAX_QUEUE) : [];
  let timer = null;
  let sending = null;
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const off = () => get(OFF_KEY) === true;

  function track(event, props) {
    if (!EVENT_RE.test(event || '') || off() || blocked()) return false;
    queue.push({
      install_id: installId,
      platform,
      app_version: String(version).slice(0, 20),
      event,
      props: cleanProps(props),
    });
    if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
    set(QUEUE_KEY, queue);
    if (enabled && !timer) timer = setTimeout(() => { timer = null; flush(); }, flushMs);
    return true;
  }

  async function flush({ keepalive = false } = {}) {
    if (!enabled || sending || !queue.length || off() || blocked()) return sending;
    const batch = queue.slice(0, BATCH);
    sending = (async () => {
      try {
        const res = await doFetch(`${url}/rest/v1/app_events`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify(batch),
          keepalive,
        });
        // 4xx: o servidor recusou esses eventos (formato), então não adianta mandar de novo.
        if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429)) {
          queue = queue.slice(batch.length);
          set(QUEUE_KEY, queue);
        }
        return res.ok;
      } catch {
        return false; // sem internet: fica na fila
      } finally {
        sending = null;
      }
    })();
    const ok = await sending;
    if (ok && queue.length) return flush({ keepalive });
    return ok;
  }

  // Devolve na hora a última configuração guardada (ou os padrões) e busca a nova por trás.
  function config(onUpdate) {
    const cached = get(CONFIG_KEY);
    const current = mergeConfig(cached?.rows);
    if (enabled) {
      doFetch(`${url}/rest/v1/app_config?select=key,value`, { headers })
        .then((res) => (res.ok ? res.json() : null))
        .then((rows) => {
          if (!Array.isArray(rows)) return;
          set(CONFIG_KEY, { at: now(), rows });
          onUpdate?.(mergeConfig(rows));
        })
        .catch(() => {});
    }
    return current;
  }

  // A pessoa pode desligar o envio (ex.: tela de privacidade). A fila some junto.
  function setEnabled(on) {
    set(OFF_KEY, !on);
    if (!on) { queue = []; set(QUEUE_KEY, queue); }
  }

  // Esvazia a fila sem desligar nada (ex.: a idade mudou pra menos de 13).
  function drop() { queue = []; set(QUEUE_KEY, queue); }

  return { track, flush, config, setEnabled, drop, isOn: () => !off(), installId: () => installId, pending: () => queue.length };
}
