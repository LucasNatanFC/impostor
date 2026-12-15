// Confere o config.js do pacote da loja: os três blocos de anúncio "live" precisam ser IDs reais
// do AdMob (ca-app-pub-<conta>/<bloco>), nunca vazios nem os de exemplo do Google (3940256099942544).
import { readFileSync } from 'node:fs';

const src = readFileSync(process.argv[2], 'utf8');
const live = src.match(/live:\s*\{([\s\S]*?)\}/)?.[1] ?? '';
const bad = ['interstitial', 'rewarded', 'banner'].filter((k) => {
  const v = live.match(new RegExp(`${k}:\\s*'([^']*)'`))?.[1] ?? '';
  return !/^ca-app-pub-\d+\/\d+$/.test(v) || v.includes('3940256099942544');
});
if (bad.length) {
  console.error(`Blocos de anúncio da loja vazios ou de exemplo: ${bad.join(', ')}`);
  process.exit(1);
}
console.log('IDs do AdMob da loja ok.');
