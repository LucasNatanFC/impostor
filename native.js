// Ponte com o app nativo (Capacitor). No navegador nada daqui muda: cada função
// cai no jeito web de sempre. Os plugins vêm do objeto Capacitor que o app nativo
// injeta na página, então o site continua sem build e sem import de pacote.
import { SITE_URL } from './config.js';

const cap = () => globalThis.Capacitor;
export const isNative = () => !!cap()?.isNativePlatform?.();

// Site (navegador fora do app): serve só pra convidado entrar numa sala pelo convite.
// Criar sala e jogar num celular só ficam no app, onde valem o grátis e o Migué Completo
// (decisão do Lucas, 15/12/2026: pelo site dava pra jogar tudo liberado e de graça).
// No computador de quem desenvolve (localhost) o site segue completo, pros testes automáticos.
const DEV_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
export const guestOnlySite = (host = globalThis.location?.hostname) => !isNative() && !DEV_HOSTS.has(String(host || '').toLowerCase());
const plugin = (name) => (isNative() ? cap().Plugins?.[name] || null : null);

// Endereço público do jogo. No app a página roda em localhost, que não serve de convite.
export function siteBase() {
  if (isNative()) return SITE_URL;
  return `${location.origin}${location.pathname}${location.search}`;
}

// Vibração: no app usa o motor de vibração do celular, no site o navigator.vibrate.
// Aceita um número (ms) ou um padrão [vibra, pausa, vibra, ...].
export function vibrate(pattern) {
  const haptics = plugin('Haptics');
  if (!haptics) return navigator.vibrate?.(pattern);
  const steps = Array.isArray(pattern) ? pattern : [pattern];
  let at = 0;
  steps.forEach((ms, i) => {
    if (i % 2 === 0 && ms > 0) setTimeout(() => haptics.vibrate({ duration: ms }).catch(() => {}), at);
    at += ms;
  });
}

// Compartilhar. Devolve 'shared', 'cancelled' ou 'unavailable' (aí quem chamou copia o link).
export async function share({ title, text, url }) {
  const sharePlugin = plugin('Share');
  try {
    if (sharePlugin) {
      await sharePlugin.share({ title, text, url, dialogTitle: title });
      return 'shared';
    }
    if (navigator.share) {
      await navigator.share({ title, text, url });
      return 'shared';
    }
  } catch (err) {
    if (err?.name === 'AbortError' || /cancel/i.test(err?.message || '')) return 'cancelled';
  }
  return 'unavailable';
}

// Convite aberto de fora (QR, WhatsApp) quando o app já está instalado.
// Só aceita links do próprio site do jogo e devolve o pedaço depois do #.
export function inviteHash(url) {
  try {
    const u = new URL(url);
    const site = new URL(SITE_URL);
    // Só a página do jogo: a raiz do site (ou /index.html). Compara sem diferenciar maiúsculas,
    // para um link digitado com letra trocada ainda abrir.
    const base = site.pathname.replace(/\/$/, '').toLowerCase();
    const path = u.pathname.toLowerCase().replace(/\/index\.html$/, '').replace(/\/$/, '');
    if (u.origin !== site.origin || path !== base) return null;
    return u.hash.length > 1 ? u.hash : null;
  } catch {
    return null;
  }
}

// O convite que abriu o app (app fechado) ou que chegou com ele aberto.
export async function launchInvite() {
  const app = plugin('App');
  if (!app?.getLaunchUrl) return null;
  try {
    const res = await app.getLaunchUrl();
    return res?.url ? inviteHash(res.url) : null;
  } catch {
    return null;
  }
}

export function onInvite(cb) {
  const app = plugin('App');
  app?.addListener?.('appUrlOpen', (e) => {
    const hash = inviteHash(e?.url || '');
    if (hash) cb(hash);
  });
}

// Barra de status sempre com texto claro: o app é sempre escuro (paleta Tríade neon).
export function followSystemBars() {
  const bar = plugin('StatusBar');
  if (!bar?.setStyle) return;
  bar.setStyle({ style: 'DARK' }).catch(() => {});
}

// 'android', 'ios' ou 'web' (o mesmo valor que a tabela de eventos aceita).
export function platform() {
  const p = isNative() ? cap().getPlatform?.() : 'web';
  return p === 'android' || p === 'ios' ? p : 'web';
}

// Botão voltar do Android. Com um ouvinte ligado, o Capacitor deixa de fechar o app sozinho,
// então quem chama decide: fechar uma folha, abrir as opções ou sair (exitApp).
export function onBackButton(cb) {
  plugin('App')?.addListener?.('backButton', () => cb());
}

export function exitApp() {
  plugin('App')?.exitApp?.();
}

// No app: enquanto há uma sala aberta, segura o processador acordado por alguns minutos
// quando a tela apaga (plugin do próprio app, SalaAcordadaPlugin.java). No site não faz nada.
export function holdRoom(on) {
  const p = plugin('SalaAcordada');
  if (!p) return;
  try {
    (on ? p.ligar() : p.desligar())?.catch?.(() => {});
  } catch { /* app antigo sem o plugin */ }
}

// Faixa de idade que a Google Play informa (API Play Age Signals, plugin do próprio app, IdadePlayPlugin.java).
// Devolve { adult: true } só quando a Play compartilha a idade e ela é 18 ou mais. Qualquer outra resposta
// (sem compartilhar, verificação pendente, erro, app antigo sem o plugin, site) vira { adult: false }.
// A idade não sai do celular: o app só guarda, na memória, se é 18+ ou não.
export async function playAgeRange() {
  const p = plugin('IdadePlay');
  if (!p) return { adult: false, status: 'sem_plugin' };
  try {
    const r = await p.consultar();
    const lower = Number.isInteger(r?.ageLower) ? r.ageLower : null;
    return { adult: r?.status === 'shared' && lower !== null && lower >= 18, status: String(r?.status || 'erro') };
  } catch {
    return { adult: false, status: 'erro' };
  }
}
