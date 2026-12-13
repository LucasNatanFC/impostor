// Confere o contraste das cores do jogo (WCAG 2.2), lendo os tokens de styles.css.
// Texto normal: 4.5:1. Texto grande (palavras escritas à mão, títulos): 3:1.
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

function tokens(block) {
  const out = {};
  for (const m of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)) out[m[1]] = m[2];
  return out;
}
const rootStart = css.indexOf(':root {');
const dark = tokens(css.slice(rootStart, css.indexOf('\n}', rootStart)));
// O app é sempre escuro (paleta Tríade neon). Se um modo claro voltar, ele também é conferido.
const lightStart = css.indexOf('@media (prefers-color-scheme: light)');
const light = lightStart < 0 ? null : { ...dark, ...tokens(css.slice(lightStart, css.indexOf('\n}\n', lightStart))) };

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const NOTES = ['n-amarelo', 'n-menta', 'n-rosa', 'n-ceu', 'n-pessego', 'n-lilas', 'n-branco', 'n-campo'];
// [texto, fundo, mínimo, descrição]
const checks = [
  ['fg', 'bg', 7, 'texto principal na mesa'],
  ['fg-2', 'bg', 4.5, 'texto secundário na mesa'],
  ['fg', 'raise', 7, 'texto nos menus'],
  ['fg-2', 'raise', 4.5, 'texto secundário nos menus'],
  ['cta-ink', 'cta', 4.5, 'texto do botão principal'],
  ['cta-off-ink', 'cta-off', 4.5, 'texto do botão desligado'],
  ['pop', 'bg', 3, 'frase do resultado (grande)'],
  ['logo-q', 'bg', 3, '"?" do logo (grande)'],
  ['danger', 'raise', 4.5, 'botão de encerrar/zerar'],
  ['award', 'raise', 3, 'título dos prêmios (grande)'],
  ['hl-ink', 'hl', 4.5, 'marca-texto nos papéis'],
  ...NOTES.map((n) => ['ink', n, 7, `caneta azul no post-it ${n.slice(2)}`]),
  ...NOTES.map((n) => ['ink-2', n, 4.5, `lápis no post-it ${n.slice(2)}`]),
  ...['n-amarelo', 'n-lilas', 'n-pessego', 'n-campo'].map((n) => ['red', n, 4.5, `caneta vermelha (texto pequeno) no post-it ${n.slice(2)}`]),
  ...['n-rosa', 'n-menta'].map((n) => ['red', n, 3, `caneta vermelha (grande) no post-it ${n.slice(2)}`]),
  ['green', 'n-lilas', 4.5, '"acertou" no post-it lilás'],
];

let fails = 0;
for (const [mode, t] of [['escuro', dark], ...(light ? [['claro', light]] : [])]) {
  console.log(`\nModo ${mode}`);
  for (const [fg, bg, min, label] of checks) {
    if (!t[fg] || !t[bg]) {
      fails++;
      console.log(`  ✗ ${label}: token --${!t[fg] ? fg : bg} não encontrado`);
      continue;
    }
    const r = ratio(t[fg], t[bg]);
    const ok = r >= min;
    if (!ok) fails++;
    console.log(`  ${ok ? '✓' : '✗'} ${label}: ${r.toFixed(1)}:1 (mínimo ${min})`);
  }
}
console.log(fails ? `\n${fails} falha(s).` : '\nTudo certo.');
process.exit(fails ? 1 : 0);
