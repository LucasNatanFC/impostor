// @ts-check
// Sorteios justos (sem viés), usados pelo jogo em rede e pelo modo de um celular.

const ALPHA = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Id aleatório com letras e números fáceis de ler (sem 0/O, 1/l). @param {number} [n] */
export function randomId(n = 12) {
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  let out = '';
  for (const b of bytes) out += ALPHA[b % ALPHA.length];
  return out;
}

/**
 * Inteiro aleatório em [0, max), sem viés (sorteio justo do impostor).
 * @param {number} max
 * @returns {number}
 */
export function randInt(max) {
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % max;
}

/**
 * Cópia embaralhada da lista (Fisher-Yates).
 * @template T
 * @param {readonly T[]} list
 * @param {(max: number) => number} [rand]
 * @returns {T[]}
 */
export function shuffle(list, rand = randInt) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
