// Sorteio de palavras sem repetir, na sala e entre salas.
//
// `used`: o que já saiu nesta sala ou partida (lista; muda no lugar).
// `memo`: o que já saiu neste celular em salas e partidas anteriores (opcional, ver deviceMemo).
// `tag`: prefixo da chave na memória do celular (nível e tipo), pra cada nível ter a sua conta.
// Quando tudo que pode sair já saiu, recomeça só com o que está neste sorteio.
export function drawFresh(pool, keyOf, used, rand, memo = null, tag = '') {
  const seen = (x) => used.includes(keyOf(x)) || !!memo?.has(tag + keyOf(x));
  let fresh = pool.filter((x) => !seen(x));
  if (!fresh.length) {
    const inPool = new Set(pool.map(keyOf));
    // Recomeça sem repetir logo de cara a última que saiu nesta sala.
    const last = [...used].reverse().find((k) => inPool.has(k));
    used.splice(0, used.length, ...used.filter((k) => !inPool.has(k)));
    memo?.forget([...inPool].map((k) => tag + k));
    fresh = pool.length > 1 && last ? pool.filter((x) => keyOf(x) !== last) : pool;
  }
  const pick = fresh[rand(fresh.length)];
  used.push(keyOf(pick));
  memo?.add(tag + keyOf(pick));
  return pick;
}

// Memória do celular: as palavras que já saíram, guardadas com get/set (localStorage no app).
// Guarda no máximo `max` (as mais antigas saem primeiro), pra nunca crescer sem fim.
export function deviceMemo(get, set, key = 'migue:usadas', max = 5000) {
  let list = null;
  const load = () => {
    if (!list) {
      const saved = get(key);
      list = new Set(Array.isArray(saved) ? saved.filter((k) => typeof k === 'string') : []);
    }
    return list;
  };
  const save = () => {
    if (list.size > max) list = new Set([...list].slice(-max));
    set(key, [...list]);
  };
  return {
    has: (k) => load().has(k),
    add: (k) => { load().delete(k); list.add(k); save(); },
    forget: (keys) => { load(); for (const k of keys) list.delete(k); save(); },
  };
}
