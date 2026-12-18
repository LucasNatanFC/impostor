// Folhas: menus e confirmações.
import { isAdultCat, shownCatId } from '../game/words.js';
import { POINTS } from '../game/rules.js';
import * as L from '../game/local.js';
import { siteBase } from '../services/native.js';
import { AGE_KEY, dlg, esc, store } from './core.js';
import { S, metrics, money, syncFirebase, track } from './state.js';
import { saveHost, schedulePublish } from './host.js';
import { saveLocal } from './local-game.js';
import { render, syncAdBanner, toast } from './render.js';
import { buyComplete, completeBlock, restoreComplete } from './premium.js';
import { getLang, setLang, t } from '../i18n/index.js';

// Só uma folha por vez: abrir outra fecha a anterior como "cancelada" (sem isso, um toque
// na folha nova também respondia a antiga).
let closeSheet = null;
function sheet(html) {
  closeSheet?.(null);
  return new Promise((resolve) => {
    dlg.innerHTML = `<div class="sheet-body">${html}</div>`;
    // Não escuta o evento "close": ele chega atrasado e fecharia a próxima folha
    // aberta em seguida (ex.: menu -> confirmação).
    const finish = (value) => {
      if (closeSheet === finish) closeSheet = null;
      dlg.removeEventListener('click', onClick);
      dlg.removeEventListener('cancel', onCancel);
      if (dlg.open) dlg.close();
      syncAdBanner();
      resolve(value);
    };
    closeSheet = finish;
    const onClick = (e) => {
      const b = e.target.closest('[data-ret]');
      if (b) finish(b.dataset.ret);
      else if (e.target === dlg) finish(null); // toque fora da folha
    };
    const onCancel = (e) => {
      e.preventDefault(); // tecla Esc / voltar
      finish(null);
    };
    dlg.addEventListener('click', onClick);
    dlg.addEventListener('cancel', onCancel);
    dlg.showModal();
    money.banner(false);
  });
}

const rulesHtml = () => `
  <h2 class="sheet-title">${t('Como jogar')}</h2>
  <ol class="rules">
    <li>${t('Quem cria a sala mostra o QR code. Cada pessoa aponta a câmera do celular e entra com o nome.')}</li>
    <li>${t('A cada rodada, todo mundo recebe a mesma palavra. Menos o impostor, que só fica sabendo que é o impostor. Ele dá o migué: finge que sabe a palavra pra não ser pego.')}</li>
    <li>${t('Começando por quem o app indicar e seguindo a roda, cada um fala uma palavra ligada à sua, sem entregar demais.')}</li>
    <li>${t('Depois de uma ou duas voltas, quem criou a sala abre a votação e cada um vota no celular em quem acha que é o impostor. Com 2 ou mais impostores, dá pra circular até esse número de nomes. Os votos ficam secretos até a revelação.')}</li>
    <li>${t('Os mais votados (um por impostor) são os acusados. Se o acusado for o impostor, a roda acertou. Empate é ponto pro impostor.')}</li>
    <li>${t('O impostor pego ainda pode roubar a vitória: ele chuta a palavra no celular antes de ela aparecer pra todo mundo.')}</li>
  </ol>
  <p><strong>${t('Palavra parecida:')}</strong> ${t('com essa opção ligada, o impostor recebe uma palavra parecida com a da roda (ônibus em vez de carro) e não sabe que é o impostor.')}</p>
  <p><strong>${t('Placar:')}</strong> ${t('voto certo num impostor vale {a}, impostor que escapa vale {b} e impostor pego que acerta a palavra vale {c}.', { a: POINTS.correct, b: POINTS.escaped, c: POINTS.stole })}</p>
  <p><strong>${t('Num celular só:')}</strong> ${t('sem internet e sem QR code. Escreva os nomes da roda e passe o celular: cada um segura o papel pra ver a própria carta. Na hora de votar, o celular passa de novo pra cada um votar escondido, ou todo mundo aponta junto pra quem acha que é o impostor.')}</p>
  <p><strong>${t('Com juiz:')}</strong> ${t('a cada rodada alguém é sorteado pra escrever a palavra e fica de fora. O juiz não recebe palavra e não vota, mas sabe quem é o impostor. Todo mundo é juiz uma vez antes de alguém repetir.')}</p>
`;

// Política de privacidade: no site é a página ao lado; no app, a do site público (abre no navegador).
const privacyUrl = () => new URL(privacyPage(), siteBase().replace(/[?#].*$/, '')).href;
/** Página da política no idioma da tela. */
export const privacyPage = () => (getLang() === 'en' ? 'privacy.html' : 'privacidade.html');

async function showRules() {
  const on = metrics.isOn();
  if (money.available() && !money.isPremium() && money.canBuy()) track('offer_view', { from: 'rules', promo: money.offer().promo });
  const ret = await sheet(`${rulesHtml()}
  <p><strong>${t('Privacidade:')}</strong> ${t('o jogo não pede conta, e-mail nem localização. Pra melhorar o jogo, ele conta o uso sem saber quem é você (quantas rodadas, em qual modo), sem nomes e sem as palavras, e manda um relatório quando o app dá erro.')} <a class="tap-link" href="${esc(privacyUrl())}" target="_blank" rel="noopener">${t('Política de privacidade')}</a></p>
  <button class="link" type="button" data-ret="stats">${on ? t('Não enviar estatísticas de uso') : t('Voltar a enviar estatísticas de uso')}</button>
  ${completeBlock()}
  <button class="btn btn-primary" type="button" data-ret="ok">${t('Entendi')}</button>`);
  if (ret === 'stats') {
    metrics.setEnabled(!on);
    syncFirebase();
    toast(on ? t('Pronto, o jogo não envia mais estatísticas de uso.') : t('Pronto, as estatísticas de uso voltaram.'));
  } else if (ret?.startsWith('buy')) buyComplete('rules', ret);
  else if (ret === 'restore') restoreComplete();
  else if (ret === 'adchoices') {
    if (!(await money.adChoices())) toast(t('Não deu pra abrir as opções de anúncios agora. Tente de novo com internet.'));
  } else if (ret === 'age') changeAge();
}

const ageLabels = () => ({ menos13: t('menos de 13 anos'), '13a17': t('de 13 a 17 anos'), '18mais': t('18 anos ou mais') });

// Configuração salva com o antigo tema Festa +18 vira Festa (a idade decide a cada rodada se a bebida entra).
function dropAdultTheme() {
  if (S.host && isAdultCat(S.host.settings.cat)) { S.host.settings.cat = shownCatId(S.host.settings.cat); saveHost(); schedulePublish(); }
  if (S.local && isAdultCat(S.local.settings.cat)) { L.setSetting(S.local, 'cat', shownCatId(S.local.settings.cat)); saveLocal(); }
  render();
}

async function changeAge() {
  const cur = store.get(AGE_KEY);
  const ret = await sheet(`
    <h2 class="sheet-title">${t('Faixa de idade')}</h2>
    <p>${t('Usada só pra ajustar anúncios e estatísticas à sua idade.')}${ageLabels()[cur] ? ` ${t('Agora: {idade}.', { idade: ageLabels()[cur] })}` : ''}</p>
    <div class="stack">
      ${Object.entries(ageLabels()).map(([id, label]) => `<button class="btn btn-paper" type="button" data-ret="${id}">${label[0].toUpperCase()}${label.slice(1)}</button>`).join('')}
      <button class="link link--paper" type="button" data-ret="close">${t('Fechar')}</button>
    </div>`);
  if (ageLabels()[ret]) {
    store.set(AGE_KEY, ret);
    if (ret === 'menos13') metrics.drop();
    syncFirebase();
    dropAdultTheme();
    toast(money.ageChanged()
      ? t('Pronto, faixa de idade atualizada. Os anúncios voltam quando você abrir o jogo de novo.')
      : t('Pronto, faixa de idade atualizada.'));
  }
}

// Migué Completo fora do "Como jogar": tela inicial e menu da sala.
async function showComplete() {
  if (!money.isPremium() && money.canBuy()) track('offer_view', { from: 'menu', promo: money.offer().promo });
  const ret = await sheet(`
    <h2 class="sheet-title">${t('Migué Completo')}</h2>
    ${completeBlock()}
    <button class="link link--paper" type="button" data-ret="close">${t('Fechar')}</button>`);
  if (ret?.startsWith('buy')) buyComplete('menu', ret);
  else if (ret === 'restore') restoreComplete();
  else if (ret === 'adchoices') {
    if (!(await money.adChoices())) toast(t('Não deu pra abrir as opções de anúncios agora. Tente de novo com internet.'));
  } else if (ret === 'age') changeAge();
}

// Idioma das telas. O app recarrega no idioma novo: textos montados na abertura também mudam,
// e a sala ou a partida salva continua de onde estava.
const LANG_BUTTON = '<button class="link" type="button" data-act="lang" lang="pt-BR">Idioma · <span lang="en">Language</span></button>';

async function showLanguage() {
  const cur = getLang();
  const opt = (id, label, lang) => `<button class="btn ${cur === id ? 'btn-primary' : 'btn-paper'}" type="button" data-ret="${id}" lang="${lang}" aria-pressed="${cur === id}">${label}</button>`;
  const ret = await sheet(`
    <h2 class="sheet-title">Idioma · <span lang="en">Language</span></h2>
    <p>${t('As palavras do jogo numa sala com QR code seguem o idioma de quem criou a sala.')}</p>
    <div class="stack">
      ${opt('pt', 'Português', 'pt-BR')}
      ${opt('en', 'English', 'en')}
      <button class="link link--paper" type="button" data-ret="close">${t('Fechar')}</button>
    </div>`);
  if ((ret === 'pt' || ret === 'en') && ret !== cur) {
    track('language', { lang: ret });
    setLang(ret);
    location.reload();
  }
}

export {
  LANG_BUTTON, closeSheet, sheet, showComplete, showLanguage, showRules,
};
