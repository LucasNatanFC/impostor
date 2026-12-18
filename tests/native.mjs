// Ponte com o app nativo (native.js), sem celular: o Capacitor é de mentira.
import { SITE_URL } from '../src/services/config.js';
import { isNative, guestOnlySite, siteBase, vibrate, share, inviteHash, launchInvite, onInvite, playAgeRange } from '../src/services/native.js';

let fails = 0;
const check = (c, m) => { console.log(`  ${c ? '✓' : '✗'} ${m}`); if (!c) fails++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const site = new URL(SITE_URL);
globalThis.location = { origin: 'https://exemplo.test', pathname: '/jogo/', search: '?broker=x' };
const calls = [];
Object.defineProperty(globalThis, 'navigator', {
  value: { vibrate: (p) => calls.push(['web-vibrate', p]) },
  configurable: true,
});

console.log('No navegador');
check(!isNative(), 'sem Capacitor não é app');
check(siteBase() === 'https://exemplo.test/jogo/?broker=x', 'convite usa o endereço da própria página');
vibrate([300, 120, 300]);
check(calls.length === 1 && calls[0][0] === 'web-vibrate', 'vibração vai pro navigator.vibrate');
check((await share({ title: 'T', text: 'x', url: 'u' })) === 'unavailable', 'sem navigator.share, quem chamou copia o link');
navigator.share = async () => { const e = new Error('x'); e.name = 'AbortError'; throw e; };
check((await share({ title: 'T', text: 'x', url: 'u' })) === 'cancelled', 'fechar a folha de compartilhar não copia o link');
delete navigator.share;
check((await launchInvite()) === null, 'sem app, nada de link de abertura');
check(guestOnlySite('jubartgames.github.io'), 'site público serve só pra convidado (sem criar sala nem jogar num celular só)');
check(guestOnlySite('migue-impostor.web.app'), 'site do convite no Firebase Hosting serve só pra convidado');
check(guestOnlySite('exemplo.test') && guestOnlySite(''), 'qualquer outro endereço também');
check(!guestOnlySite('127.0.0.1') && !guestOnlySite('localhost') && !guestOnlySite('LOCALHOST') && !guestOnlySite('[::1]'), 'no computador de quem desenvolve o site fica completo (testes)');

console.log('No app (Capacitor de mentira)');
const listeners = {};
const native = [];
globalThis.Capacitor = {
  isNativePlatform: () => true,
  Plugins: {
    Haptics: { vibrate: async (o) => native.push(['haptic', o.duration]) },
    Share: { share: async (o) => native.push(['share', o.url]) },
    App: {
      getLaunchUrl: async () => ({ url: `${SITE_URL}#r=abcdefgh123&k=${'a'.repeat(22)}&b=s` }),
      addListener: (ev, cb) => { listeners[ev] = cb; },
    },
  },
};
check(isNative(), 'com Capacitor é app');
check(!guestOnlySite('jubartgames.github.io') && !guestOnlySite('localhost'), 'no app tudo funciona, com as regras do grátis e do Completo');
check(siteBase() === SITE_URL, 'convite feito no app usa o site público, nunca localhost');
check(SITE_URL === 'https://migue-impostor.web.app/', 'convite do app aponta pro site no Firebase Hosting');
check(inviteHash(`https://migue-impostor.web.app/#r=abcdefgh123&k=${'a'.repeat(22)}&b=s`) !== null && inviteHash('https://jubartgames.github.io/migue_impostor/#r=abcdefgh123') === null, 'só o endereço novo abre a sala no app');
check(inviteHash(`https://migue-impostor.web.app/index.html#r=abcdefgh123&k=${'a'.repeat(22)}`) !== null, 'convite com /index.html também abre a sala');
check(inviteHash('https://migue-impostor.web.app/privacidade.html#r=abcdefgh123') === null, 'outra página do site não vira convite');
calls.length = 0;
vibrate([300, 120, 300]);
await wait(500);
check(calls.length === 0 && native.filter((c) => c[0] === 'haptic').map((c) => c[1]).join() === '300,300', 'padrão de vibração vira dois toques do motor do celular');
check((await share({ title: 'T', text: 'x', url: 'https://site/#r=1' })) === 'shared' && native.at(-1)[1] === 'https://site/#r=1', 'compartilha pela folha nativa');
check((await launchInvite()) === `#r=abcdefgh123&k=${'a'.repeat(22)}&b=s`, 'link que abriu o app vira o # da sala');

let got = null;
onInvite((h) => { got = h; });
listeners.appUrlOpen({ url: `${SITE_URL}#r=zzzzzzzz9&k=${'b'.repeat(22)}` });
check(got === `#r=zzzzzzzz9&k=${'b'.repeat(22)}`, 'convite com o app aberto chega pro jogo');
got = null;
listeners.appUrlOpen({ url: 'https://golpe.example/#r=zzzzzzzz9' });
check(got === null, 'link de outro site é ignorado');

console.log('Filtro de convite');
check(inviteHash(`${SITE_URL}`) === null, 'site sem # não é convite');
check(inviteHash(`${SITE_URL.replace(/\/$/, '')}#r=semBarra1&k=${'c'.repeat(22)}`) !== null, 'convite sem a barra final ainda abre a sala');
check(inviteHash(`${site.origin}/outra-coisa/#r=1`) === null || site.pathname === '/', 'outro caminho do mesmo domínio não é convite');
check(inviteHash('não é url') === null, 'texto qualquer não quebra');

console.log('Idade pela Google Play');
{
  const plugins = globalThis.Capacitor.Plugins;
  const with18 = async (r) => { plugins.IdadePlay = { consultar: async () => r }; return (await playAgeRange()).adult; };
  check(await with18({ status: 'shared', ageLower: 18 }), '18 ou mais pela Play: adulto');
  check(!(await with18({ status: 'shared', ageLower: 16, ageUpper: 17 })), '16 a 17: não é adulto');
  check(!(await with18({ status: 'shared' })), 'compartilhou sem faixa: não é adulto');
  check(!(await with18({ status: 'not_shared' })), 'não compartilhou: não é adulto');
  check(!(await with18({ status: 'verification_required', ageLower: 18 })), 'verificação pendente: não é adulto');
  check(!(await with18({ status: 'erro' })), 'erro: não é adulto');
  plugins.IdadePlay = { consultar: async () => { throw new Error('x'); } };
  check((await playAgeRange()).adult === false, 'plugin com erro: não é adulto');
  delete plugins.IdadePlay;
  check((await playAgeRange()).adult === false, 'app antigo sem o plugin: não é adulto');
}

console.log(fails ? `\n${fails} falha(s).` : '\nTudo certo.');
process.exit(fails ? 1 : 0);
