// Migué Completo: oferta, compra e anúncios (só no app).
import { freeTier } from '../services/monetize.js';
import { esc } from './core.js';
import { S, money, shownCats, track } from './state.js';
import { schedulePublish } from './host.js';
import { render, toast } from './render.js';
import { sheet } from './sheets.js';

function completeBlock() {
  if (!money.available()) return '';
  const choices = `${money.needsAdChoices() ? '<button class="link" type="button" data-ret="adchoices">Opções de anúncios</button>' : ''}
  <button class="link" type="button" data-ret="age">Mudar a faixa de idade</button>`;
  if (money.isPremium()) {
    return `<p data-complete><strong>Migué Completo:</strong> ativo neste celular. Sem anúncios, com todos os temas, níveis e modos, e sala com QR code sem limite. Obrigado!</p>
  <button class="link" type="button" data-ret="age">Mudar a faixa de idade</button>`;
  }
  // Enquanto a loja não estiver ligada (versão de teste), não oferece compra nem restaurar.
  if (!money.canBuy()) return choices;
  return `<div class="offer" data-complete>${offerBox()}</div>
  <button class="btn btn-paper" type="button" data-ret="buy:${esc(money.productNow())}">${esc(buyLabel())}</button>
  <button class="link" type="button" data-ret="restore">Restaurar compra</button>
  ${choices}`;
}

// Texto do botão de compra: com o preço quando há, senão sem número.
const buyLabel = () => {
  const p = money.price();
  return p ? `Comprar por ${p}` : 'Comprar o Migué Completo';
};

// O que vem no Migué Completo, com o preço da hora. Na promoção, o preço cheio aparece riscado
// e a data de fim aparece sempre (sem contagem regressiva).
function offerBox() {
  const o = money.offer();
  const free = freeTier(S.config);
  const max = money.qrMax();
  // Lançamento: o preço cheio ainda não foi cobrado, então não risca (CDC: "de" tem que ser preço real).
  // Promoções depois do lançamento: cheio riscado. Nos dois, a data de fim, sem contagem regressiva.
  // Sem o preço da loja fora do Brasil, não aparece número (nem riscado): a Play mostra antes de cobrar.
  const now = money.price();
  const full = money.fullPrice();
  const nowLine = now ? `<p class="offer-price" data-offer-price><strong>${esc(now)}</strong></p>` : '';
  let price = nowLine;
  if (o.promo && o.kind === 'sale') {
    price = `${now && full ? `<p class="offer-price" data-offer-price><s data-offer-full><span class="sr-only">de </span>${esc(full)}</s> <strong><span class="sr-only">por </span>${esc(now)}</strong></p>` : nowLine}
       ${now ? `<p class="offer-until" data-offer-until>${esc(o.label)} até ${o.until}.</p>` : ''}`;
  } else if (o.promo) {
    price = `${nowLine}
       ${now ? `<p class="offer-until" data-offer-until>${esc(o.label)} até ${o.until}.${full ? ` Depois, ${esc(full)}.` : ''}</p>` : ''}`;
  }
  return `<p class="offer-name">Migué Completo</p>
    ${price}
    <ul class="offer-perks">
      <li>Sem anúncios, também pra quem entra na sua sala pelo app</li>
      <li>Todos os ${shownCats().length} temas (no grátis são ${free.cats.filter((id) => shownCats().some((c) => c.id === id)).length})</li>
      <li>Níveis Difícil e Impossível</li>
      <li>Palavra parecida e modo juiz</li>
      <li>Sala com QR code pra mais de ${max} pessoas</li>
    </ul>
    <p class="muted">Pagamento único, sem assinatura. Vale pra sempre nesta conta da loja.</p>`;
}

// Vídeo com prêmio que não veio: sem internet ou o AdMob sem vídeo pra mandar agora.
const videoFailText = (res) => (res === 'offline'
  ? 'Sem internet pra carregar o vídeo. Conecte e tente de novo.'
  : 'Nenhum vídeo disponível agora. Tente de novo daqui a pouco.');

// Folha de oferta: compra, vídeo (quando faz sentido), restaurar e "Agora não".
// O botão de compra leva o produto mostrado (buy:<id>): se a promoção acabar antes do toque, não cobra outro preço.
function offerSheet({ title, lead = '', watch = '', from = '' }) {
  const buy = money.canBuy();
  if (buy) track('offer_view', { from, promo: money.offer().promo });
  return sheet(`
    <h2 class="sheet-title">${esc(title)}</h2>
    ${lead ? `<p>${esc(lead)}</p>` : ''}
    ${buy ? `<div class="offer" data-offer>${offerBox()}</div>` : ''}
    <div class="stack">
      ${buy ? `<button class="btn btn-primary" type="button" data-ret="buy:${esc(money.productNow())}">${esc(buyLabel())}</button>` : ''}
      ${watch ? `<button class="btn ${buy ? 'btn-paper' : 'btn-primary'}" type="button" data-ret="watch">${esc(watch)}</button>` : ''}
      ${buy ? '<button class="link link--paper" type="button" data-ret="restore">Restaurar compra</button>' : ''}
      <button class="link link--paper" type="button" data-ret="no">Agora não</button>
    </div>`);
}

// Depois do 2º anúncio entre partidas da sessão, uma vez: lembra que dá pra tirar os anúncios.
async function nudgeOffer() {
  const ret = await offerSheet({ title: 'Cansou dos anúncios?', lead: 'Com o Migué Completo, a próxima rodada já vem sem anúncio. E ainda libera o resto do jogo.', from: 'nudge' });
  if (ret?.startsWith('buy')) await buyComplete('nudge', ret);
  else if (ret === 'restore') await restoreComplete();
}

async function buyComplete(from = 'menu', ret = '') {
  const shown = ret.startsWith('buy:') ? ret.slice(4) : null;
  const res = await money.buy(from, shown);
  if (res === 'ok') toast('Pronto! O Migué Completo está ativo neste celular.');
  else if (res === 'changed') toast(money.price() ? `O preço mudou agora: o Migué Completo está por ${money.price()}. Confira e toque de novo.` : 'O preço mudou agora. Confira e toque de novo.');
  else if (res === 'pending') toast('Pagamento em análise na loja. O Migué Completo libera sozinho quando a loja confirmar.');
  else if (res === 'paid') toast('Pagamento recebido, mas o Completo ainda não liberou. Toque em Restaurar compra daqui a pouco; se não der, escreva pra jubart.contato@gmail.com.');
  else if (res === 'unavailable') toast('Não deu pra falar com a loja agora. Tente de novo com internet.');
  if (res === 'ok' && S.mode === 'host') schedulePublish(); // convidados param de esperar a sala liberar
  render();
  return res === 'ok';
}

async function restoreComplete() {
  const res = await money.restore();
  if (res === 'ok') {
    toast('Compra restaurada. O Migué Completo está ativo.');
    if (S.mode === 'host') schedulePublish();
  } else if (res === 'none') toast('Não achamos uma compra nesta conta da loja.');
  else toast('Não deu pra falar com a loja agora. Tente de novo com internet.');
  render();
}

// Sala com QR code acima do limite grátis: a pessoa escolhe compra, vídeo ou esperar.
async function unlockQr(n) {
  const max = money.qrMax();
  const ret = await offerSheet({
    title: `Sala com ${n} pessoas`,
    lead: `No grátis, a sala com QR code vai até ${max} pessoas. Pra começar com ${n}, compre o Migué Completo ou assista um vídeo que libera a sala até você fechar o app.`,
    watch: 'Assistir um vídeo e liberar a sala',
    from: 'qr_limit',
  });
  if (ret === 'watch') {
    const res = await money.watchForQr();
    if (res === 'ok') { toast('Sala liberada até você fechar o app.'); return true; }
    toast(res === 'cancelled' ? 'O vídeo fechou antes do fim, a sala continua no limite.' : videoFailText(res));
    return false;
  }
  if (ret?.startsWith('buy')) return buyComplete('qr_limit', ret);
  if (ret === 'restore') { await restoreComplete(); return !money.qrLocked(n); }
  toast('Pra começar sem liberar, toque em "tirar" em alguém da roda.');
  return false;
}

export {
  buyComplete, completeBlock, nudgeOffer, offerSheet, restoreComplete, unlockQr, videoFailText,
};
