// Faixa de idade: pergunta do app e idade informada pela Google Play.
import { isNative, platform, playAgeRange } from '../services/native.js';
import { AGE_KEY, store } from './core.js';
import { S, adultOk, rt } from './state.js';
import { sendHello } from './player.js';
import { render } from './render.js';

// A faixa de idade vem antes de tudo no app: os anúncios só começam depois da resposta.
let ageDone;
const ageAnswered = new Promise((resolve) => { ageDone = resolve; });

async function askAge() {
  if (!(isNative() && platform() === 'android') || store.get(AGE_KEY)) return ageDone();
  S.ageAsk = true;
  render();
  await ageAnswered;
}

// Idade pela Google Play (só no app Android). Não trava a abertura: até a resposta chegar, sem bebida.
// Se chegar com 18+ e este celular já está numa sala como convidado, avisa o anfitrião de novo.
async function checkPlayAge() {
  const r = await playAgeRange();
  const was = adultOk();
  rt.playAdult = r.adult === true;
  if (!was && adultOk() && S.me?.joined && S.mode !== 'host') sendHello().catch(() => {});
}

export {
  ageAnswered, ageDone, askAge, checkPlayAge,
};
