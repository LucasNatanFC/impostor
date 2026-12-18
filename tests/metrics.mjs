// Eventos de uso e configuração remota (metrics.js), com um Supabase de mentira e sem rede.
import { createMetrics, cleanProps, mergeConfig, DEFAULT_CONFIG } from '../src/services/metrics.js';
import { offerState, freeTier } from '../src/services/monetize.js';

let fails = 0;
const check = (c, m) => { console.log(`  ${c ? '✓' : '✗'} ${m}`); if (!c) fails++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
}

// Supabase falso: guarda o que chega e pode ficar "sem internet".
function fakeSupabase(rows = []) {
  const got = { events: [], calls: [], offline: false, status: 201, config: rows };
  got.fetch = async (url, opts = {}) => {
    got.calls.push({ url, opts });
    if (got.offline) throw new TypeError('Failed to fetch');
    if (url.endsWith('/rest/v1/app_events')) {
      if (got.status < 300) got.events.push(...JSON.parse(opts.body));
      return { ok: got.status < 300, status: got.status };
    }
    if (url.includes('/rest/v1/app_config')) return { ok: true, status: 200, json: async () => got.config };
    return { ok: false, status: 404 };
  };
  return got;
}
const URL_ = 'https://exemplo.supabase.co';
const KEY = 'sb_publishable_teste';

console.log('Propriedades');
const p = cleanProps({ mode: 'qr', players: 5, similar: true, name: 'x'.repeat(100), obj: { a: 1 }, 'Bad Key': 1, nan: NaN });
check(p.mode === 'qr' && p.players === 5 && p.similar === true, 'aceita texto, número e sim/não');
check(p.name.length === 60 && !('obj' in p) && !('Bad Key' in p) && !('nan' in p), 'corta texto longo e descarta objeto, chave estranha e NaN');

console.log('Eventos');
const sb = fakeSupabase();
const st = memStorage();
const m = createMetrics({ url: URL_, key: KEY, platform: 'android', version: '1.0.0', storage: st, fetch: sb.fetch, flushMs: 10 });
const id = m.installId();
check(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id), 'aparelho ganha um id aleatório');
check(createMetrics({ url: URL_, key: KEY, storage: st, fetch: sb.fetch }).installId() === id, 'o id fica o mesmo depois de reabrir');
check(m.track('app_open', {}) && m.track('round_start', { mode: 'qr', players: 6 }), 'registra eventos');
check(!m.track('Nome Ruim'), 'recusa nome de evento fora do padrão');
await wait(50);
check(sb.events.length === 2 && m.pending() === 0, 'envia em lote e esvazia a fila');
const call = sb.calls.find((c) => c.url.endsWith('app_events'));
check(call.opts.method === 'POST' && call.opts.headers.apikey === KEY && call.opts.headers.Prefer === 'return=minimal', 'POST com a chave publicável, sem pedir os dados de volta');
const row = sb.events[0];
check(row.install_id === id && row.platform === 'android' && row.app_version === '1.0.0' && row.event === 'app_open', 'linha no formato da tabela app_events');
check(Object.keys(row).sort().join() === 'app_version,event,install_id,platform,props', 'nenhum campo além dos da tabela (hora fica com o servidor)');

sb.offline = true;
m.track('round_end', { result: 'caught' });
await wait(50);
check(m.pending() === 1, 'sem internet o evento fica na fila');
const m2 = createMetrics({ url: URL_, key: KEY, storage: st, fetch: sb.fetch, flushMs: 10 });
check(m2.pending() === 1, 'a fila sobrevive a fechar o app');
sb.offline = false;
await m2.flush();
check(m2.pending() === 0 && sb.events.at(-1).event === 'round_end', 'quando a internet volta, a fila vai');

sb.status = 400;
m2.track('qr_join', { via: 'web' });
await m2.flush();
check(m2.pending() === 0, 'evento recusado pelo servidor (400) não fica tentando pra sempre');
sb.status = 503;
m2.track('qr_join', { via: 'web' });
await m2.flush();
check(m2.pending() === 1, 'servidor fora do ar (503): tenta de novo depois');
sb.status = 201;
await m2.flush();

for (let i = 0; i < 260; i++) m2.track('ad_shown', { i });
check(m2.pending() === 200, 'fila tem limite (200), não enche o celular');
sb.offline = false;
await m2.flush();
check(m2.pending() === 0, 'fila grande vai em vários lotes');

m2.setEnabled(false);
check(!m2.track('app_open') && m2.pending() === 0, 'com o envio desligado, nada é guardado nem enviado');
m2.setEnabled(true);
check(m2.track('app_open'), 'religar volta a registrar');

const none = createMetrics({ url: '', key: '', storage: memStorage(), fetch: sb.fetch });
const before = sb.calls.length;
none.track('app_open');
await none.flush();
check(sb.calls.length === before, 'sem endereço do Supabase (testes locais), não sai nada pra rede');

console.log('Configuração remota');
check(JSON.stringify(mergeConfig(null)) === JSON.stringify(DEFAULT_CONFIG), 'sem tabela, usa os padrões');
const cfg = mergeConfig([
  { key: 'qr_free_max_players', value: 6 },
  { key: 'price_brl', value: 9.9 },
  { key: 'ad_interstitial', value: { skip_first_rounds: 1, every_n_rounds: 3, outra: 9 } },
  { key: 'desconhecida', value: 1 },
]);
check(cfg.qr_free_max_players === 6 && cfg.price_brl === 9.9 && cfg.ad_interstitial.every_n_rounds === 3 && cfg.ad_interstitial.skip_first_rounds === 1, 'valores da tabela trocam os padrões');
check(!('desconhecida' in cfg) && !('outra' in cfg.ad_interstitial), 'chave desconhecida é ignorada');
{
  // Oferta e grátis chegam da tabela até a tela.
  const c = mergeConfig([{ key: 'offer', value: { promo_until: '2099-01-01', promo_kind: 'sale' } }, { key: 'free_tier', value: { cats: ['comida'] } }, { key: 'offer', value: [1] }]);
  check(c.offer?.promo_until === '2099-01-01' && freeTier(c).cats.join() === 'comida', 'offer e free_tier da tabela chegam no app');
  check(offerState(mergeConfig([{ key: 'offer', value: { promo_until: new Date(Date.now() + 5 * 86400e3).toISOString().slice(0, 10) } }])).promo, 'promoção ligada pela tabela');
}
const bad = mergeConfig([{ key: 'qr_free_max_players', value: '999' }, { key: 'price_brl', value: -1 }]);
check(bad.qr_free_max_players === 5 && bad.price_brl === 7.9, 'valor errado ou absurdo não quebra o app');

const sb2 = fakeSupabase([{ key: 'qr_free_max_players', value: 4 }]);
const st2 = memStorage();
const mc = createMetrics({ url: URL_, key: KEY, storage: st2, fetch: sb2.fetch });
let updated = null;
const first = mc.config((c) => { updated = c; });
check(first.qr_free_max_players === 5, 'primeira abertura usa o padrão na hora, sem esperar a rede');
await wait(20);
check(updated?.qr_free_max_players === 4, 'a configuração nova chega e muda o app');
const again = createMetrics({ url: URL_, key: KEY, storage: st2, fetch: async () => { throw new Error('offline'); } });
check(again.config().qr_free_max_players === 4, 'sem internet, usa a última configuração recebida');
const cfgCall = sb2.calls.find((c) => c.url.includes('app_config'));
check(cfgCall.url.endsWith('/rest/v1/app_config?select=key,value') && !cfgCall.opts.method, 'configuração só é lida (GET), nunca escrita');


// Menos de 13 anos: nada sai do celular.
let kid = false;
const sb3 = fakeSupabase();
const mk = createMetrics({ url: URL_, key: KEY, storage: memStorage(), fetch: sb3.fetch, flushMs: 1, blocked: () => kid });
mk.track('app_open', {});
kid = true;
check(mk.track('round_start', {}) === false, 'com menos de 13, o evento não entra na fila');
await mk.flush();
check(!sb3.calls.some((c) => c.url.includes('app_events')), 'com menos de 13, nada é enviado');
mk.drop();
check(mk.pending() === 0, 'a fila de antes da resposta é apagada');

console.log(fails ? `\n${fails} falha(s).` : '\nTudo certo.');
process.exit(fails ? 1 : 0);
