// Trancas do Migué Completo nas telas (só no app).
import { ALL, DEFAULT_LEVEL, labelFor, levelLabel, levelOf, isAdultCat, shownCatId } from '../../game/words.js';
import { getLang } from '../../i18n/index.js';
import { joinNames } from '../../game/rules.js';
import { freeTier } from '../../services/monetize.js';
import { esc } from '../core.js';
import { S, money, track } from '../state.js';
import { toast } from '../render.js';
import { buyComplete, offerSheet, restoreComplete, videoFailText } from '../premium.js';
import { t } from '../../i18n/index.js';

const LOCK_SVG = `<svg class="lock" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M5 7V5a3 3 0 0 1 6 0v2h.5A1.5 1.5 0 0 1 13 8.5v5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 13.5v-5A1.5 1.5 0 0 1 4.5 7H5Zm1.5 0h3V5a1.5 1.5 0 0 0-3 0v2Z"/></svg>`;

// Chip de tema ou dificuldade: trancado mostra o cadeado e, ao tocar, a oferta.
function chip(kind, id, label, pressed, attr, extra = '') {
  const locked = money.locked(kind, id);
  const name = locked ? ` aria-label="${t('{item}, do Migué Completo', { item: esc(label) })}"` : '';
  return `<button class="chip${extra ? ` ${extra}` : ''}${locked ? ' chip--locked' : ''}" type="button" ${attr}="${id}"${locked ? ' data-locked' : ''}${name} aria-pressed="${pressed}">${locked ? LOCK_SVG : ''}${label}</button>`;
}
const lockAttr = (kind, id) => (money.locked(kind, id) ? 'data-locked' : '');
const lockNote = (kind, id) => (money.locked(kind, id) ? ` <span class="lock-tag">${LOCK_SVG}Completo</span>` : '');

// Nome do que está trancado e a concordância ("liberado" ou "liberada").
const LOCK_NAME = {
  cat: (id) => {
    const nome = labelFor(id, getLang());
    return [t('O tema {nome} é do Migué Completo', { nome }), t('O tema {nome} está liberado até você fechar o app.', { nome })];
  },
  level: (id) => {
    const nome = levelLabel(id, getLang());
    return [t('O nível {nome} é do Migué Completo', { nome }), t('O nível {nome} está liberado até você fechar o app.', { nome })];
  },
  mode: (id) => (id === 'judge'
    ? [t('O modo juiz é do Migué Completo'), t('O modo juiz está liberado até você fechar o app.')]
    : [t('A palavra parecida é do Migué Completo'), t('A palavra parecida está liberada até você fechar o app.')]),
};

// Toque em algo trancado: oferta com compra ou vídeo que libera só isso até fechar o app.
async function unlockFeature(kind, id) {
  track('lock_tap', { kind, item: id });
  const [title, unlocked] = LOCK_NAME[kind](id);
  const ret = await offerSheet({
    title,
    lead: money.canBuy()
      ? t('Compre uma vez e libere tudo, ou assista um vídeo pra liberar só isso até fechar o app.')
      : t('Assista um vídeo pra liberar só isso até fechar o app.'),
    watch: t('Assistir um vídeo e liberar'),
    from: `lock_${kind}`,
  });
  if (ret?.startsWith('buy')) return buyComplete(`lock_${kind}`, ret);
  if (ret === 'restore') { await restoreComplete(); return !money.locked(kind, id); }
  if (ret === 'watch') {
    const res = await money.watchToUnlock(`${kind}:${id}`);
    if (res === 'ok') { toast(unlocked); return true; }
    toast(res === 'cancelled' ? t('O vídeo fechou antes do fim, então não liberou.') : videoFailText(res));
  }
  return false;
}

// Antes de começar: opção trancada que ficou salva (liberada por vídeo numa sessão anterior)
// volta pra uma grátis, com aviso. Devolve false quando mudou algo, pra pessoa ver antes de começar.
function freeCheck(st, set) {
  // Configuração antiga com o tema Festa +18: vira Festa (as palavras de bebida entram só quando a idade deixa).
  if (isAdultCat(st.cat)) set('cat', shownCatId(st.cat));
  const changed = [];
  if (money.locked('cat', st.cat)) { set('cat', ALL.id); changed.push(t('o tema')); }
  if (money.locked('level', levelOf(st.level))) { set('level', freeTier(S.config).levels.includes(DEFAULT_LEVEL) ? DEFAULT_LEVEL : freeTier(S.config).levels[0] || DEFAULT_LEVEL); changed.push(t('a dificuldade')); }
  if (st.similar && money.locked('mode', 'similar')) { set('similar', false); changed.push(t('a palavra parecida')); }
  if (st.judge && money.locked('mode', 'judge')) { set('judge', false); changed.push(t('o modo juiz')); }
  if (!changed.length) return true;
  toast(t('Sem o Migué Completo, mudei {itens}. Confira e comece de novo.', { itens: joinNames(changed) }));
  return false;
}

// Sala com QR no modo grátis: avisa o limite antes, e não só na hora de começar.
function limitNote(n) {
  if (!money.qrLimited()) return '';
  const max = money.qrMax();
  if (n <= max) return `<p class="muted note" data-limit>${t('A sala grátis vai até {max} pessoas.', { max })}</p>`;
  return `<div class="limit-box" data-limit role="status">
      <p>${t('Com {n} pessoas, a sala passou do limite grátis de {max}. Pra começar, libere a sala ou toque em <strong>tirar</strong> em alguém.', { n, max })}</p>
      <button class="btn btn-ghost btn-small" type="button" data-act="unlock">${t('Liberar a sala')}</button>
    </div>`;
}

export {
  chip, freeCheck, limitNote, lockAttr, lockNote, unlockFeature,
};
