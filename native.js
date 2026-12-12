// Ponte com o app nativo (Capacitor). No navegador nada daqui muda: cada função
// cai no jeito web de sempre. Os plugins vêm do objeto Capacitor que o app nativo
// injeta na página, então o site continua sem build e sem import de pacote.
import { SITE_URL } from './config.js';

const cap = () => globalThis.Capacitor;
export const isNative = () => !!cap()?.isNativePlatform?.();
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
    // Aceita /Impostor e /impostor: o repositório mudou para minúsculo e convites antigos usam a maiúscula.
    if (u.origin !== site.origin || !u.pathname.toLowerCase().startsWith(site.pathname.toLowerCase())) return null;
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

// Barra de status com texto claro no tema escuro e escuro no tema claro, seguindo o celular.
export function followSystemBars() {
  const bar = plugin('StatusBar');
  if (!bar?.setStyle || !globalThis.matchMedia) return;
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const apply = () => bar.setStyle({ style: dark.matches ? 'DARK' : 'LIGHT' }).catch(() => {});
  apply();
  dark.addEventListener?.('change', apply);
}

// 'android', 'ios' ou 'web' (o mesmo valor que a tabela de eventos aceita).
export function platform() {
  const p = isNative() ? cap().getPlatform?.() : 'web';
  return p === 'android' || p === 'ios' ? p : 'web';
}
