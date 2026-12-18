// Impostor — jogo de roda. Um celular cria a sala e mostra o QR code; cada pessoa
// escaneia e entra. A cada rodada o celular do anfitrião sorteia a palavra e o(s)
// impostor(es) e manda uma carta secreta para cada um, inclusive para ele mesmo.
import { isNative, guestOnlySite, launchInvite, onInvite, followSystemBars, onBackButton, exitApp, holdRoom } from './services/native.js';
import { ACTIVE_KEY, ACTIVE_TTL, HOST_KEY, ROOM_TTL, app, dlg, meKey, store } from './app/core.js';
import { S, money, syncFirebase, track } from './app/state.js';
import { hostConnect } from './app/host.js';
import { forgetRoom, parseInvite, playerLeave, playerOpen, rememberRoom } from './app/player.js';
import { LOCAL_KEY, localExit, localOpen } from './app/local-game.js';
import { viewMessage } from './app/views/room.js';
import { render } from './app/render.js';
import { showMenu } from './app/menus.js';
import { keepAwake } from './app/events.js';
import { ageAnswered, askAge, checkPlayAge } from './app/age.js';
import { syncDocument, t } from './i18n/index.js';

async function boot() {
  syncDocument();
  await askAge();
  checkPlayAge().catch(() => {});
  syncFirebase();
  track('app_open', {});
  // No app, um convite que abriu o app chega como link: vira o # da página, como no site.
  if (isNative() && !location.hash) {
    const hash = await launchInvite();
    if (hash) history.replaceState(null, '', location.pathname + hash);
  }
  if (!(window.isSecureContext || isNative()) || !crypto?.subtle) {
    app.innerHTML = viewMessage('Abra pelo link seguro', t('O jogo precisa de uma conexão https para funcionar.'));
    return;
  }
  const invite = parseInvite();
  const saved = store.get(HOST_KEY);
  const alive = !guestOnlySite() && saved?.room && Date.now() - saved.created < ROOM_TTL;
  if (saved && !alive) store.del(HOST_KEY);

  if (invite === 'invalid') {
    S.invalid = true;
    S.mode = 'player';
    render();
    return;
  }
  // Quem criou a sala abriu o próprio convite: volta pra sala.
  if (invite && alive && invite.room === saved.room) history.replaceState(null, '', location.pathname + location.search);

  if (invite && !(alive && invite.room === saved.room)) {
    S.mode = 'player';
    S.invite = invite;
    render();
    await playerOpen();
    if (S.me.joined) {
      keepAwake();
      holdRoom(true);
      rememberRoom(true);
    }
    return;
  }
  // O app fechou no meio de uma sala em que este aparelho era convidado: volta pra ela.
  const active = !alive && !invite && store.get(ACTIVE_KEY);
  if (active?.room && Date.now() - (active.at || 0) < ACTIVE_TTL) {
    const b = typeof active.broker === 'number' ? active.broker : encodeURIComponent(active.broker ?? '');
    history.replaceState(null, '', `${location.pathname}${location.search}#r=${active.room}&k=${active.key}&b=${b}`);
    const back = parseInvite();
    if (back && back !== 'invalid' && store.get(meKey(back.room))?.joined) {
      S.mode = 'player';
      S.invite = back;
      render();
      await playerOpen();
      keepAwake();
      holdRoom(true);
      return;
    }
    history.replaceState(null, '', location.pathname + location.search);
  }
  if (active) forgetRoom();
  if (!alive && !invite && !guestOnlySite()) {
    // Partida num celular só que ficou no meio (a tela recarregou): volta pra ela.
    const local = store.get(LOCAL_KEY);
    if (local?.kind === 'local' && local.round && local.round.phase !== 'reveal' && Date.now() - (local.touched || 0) < ROOM_TTL) {
      localOpen();
      return;
    }
  }
  if (alive) {
    S.mode = 'host';
    S.host = saved;
    delete S.host.brk; // intervalo de anúncio de antes do app fechar
    S.hostView = saved.round ? 'round' : 'lobby';
    await hostConnect();
    keepAwake();
    return;
  }
  render();
}

window.addEventListener('hashchange', () => location.reload());
followSystemBars();
// Convite aberto com o app já aberto: troca o # e a página recarrega na sala.
onInvite((hash) => { if (hash !== location.hash) location.hash = hash; });

// No app os arquivos já vêm dentro dele, então o service worker só roda no site.
if ('serviceWorker' in navigator && location.protocol === 'https:' && !isNative()) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Depois da primeira tela: loja e consentimento de anúncios (só no app).
// Não espera a sala conectar: sem internet, o consentimento fica pra quando o vídeo for pedido.
boot();
ageAnswered.then(() => setTimeout(() => { money.start().catch(() => {}); }, 800));

// Botão voltar do Android: fecha a folha aberta ou abre as opções, em vez de fechar o app no meio da partida.
onBackButton(() => {
  if (dlg.open) {
    dlg.dispatchEvent(new Event('cancel', { cancelable: true }));
    return;
  }
  if (S.ageAsk) return exitApp();
  if (S.mode === 'player' && (S.view?.closed || S.view?.kicked?.includes(S.me?.id) || S.view?.moved?.includes(S.me?.id) || (!S.view && S.searchSlow))) return playerLeave(false);
  if (S.mode === 'home' && !S.invalid) return exitApp();
  if (S.mode === 'player' && !S.me?.joined) return playerLeave(false);
  if (S.mode === 'host' && S.hostView === 'round') {
    S.hostView = 'lobby';
    render();
    return;
  }
  if (S.mode === 'local' && S.localView === 'setup' && !S.local?.round) return localExit(false);
  showMenu();
});
