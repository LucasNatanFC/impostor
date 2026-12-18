// Firebase (firebase.js) com plugins de mentira: idade, escolha de estatísticas e erros do jogo.
import { createFirebase, firebaseState, parseStack, cleanMessage } from '../src/services/firebase.js';

let fails = 0;
const check = (c, m) => { console.log(`  ${c ? '✓' : '✗'} ${m}`); if (!c) fails++; };

function fakePlugins({ broken = false } = {}) {
  const calls = [];
  const fn = (name) => (opts) => {
    calls.push([name, opts]);
    if (broken) throw new Error('Default FirebaseApp is not initialized');
    return Promise.resolve();
  };
  return {
    calls,
    plugins: {
      FirebaseAnalytics: { setEnabled: fn('an.setEnabled'), setConsent: fn('an.setConsent'), resetAnalyticsData: fn('an.reset') },
      FirebaseCrashlytics: { setEnabled: fn('cr.setEnabled'), deleteUnsentReports: fn('cr.deleteUnsent'), recordException: fn('cr.record') },
    },
  };
}
const last = (calls, name) => calls.filter(([n]) => n === name).pop()?.[1];
const consent = (calls, type) => calls.filter(([n, o]) => n === 'an.setConsent' && o.type === type).pop()?.[1]?.status;

console.log('Quem tem Analytics');
check(!firebaseState({ age: null, statsOn: true }).analytics, 'sem resposta de idade: desligado');
check(!firebaseState({ age: 'menos13', statsOn: true }).analytics, 'menos de 13: desligado');
check(firebaseState({ age: '13a17', statsOn: true }).analytics, '13 a 17: ligado (sem ID de publicidade)');
check(firebaseState({ age: '18mais', statsOn: true }).analytics, '18 ou mais: ligado');
check(!firebaseState({ age: '18mais', statsOn: false }).analytics && !firebaseState({ age: '18mais', statsOn: false }).crashlytics,
  '"Não enviar estatísticas" desliga Analytics e Crashlytics');
check(!firebaseState({ age: 'menos13', statsOn: true }).crashlytics, 'menos de 13: sem relatório de travamento');
check(!firebaseState({ age: null, statsOn: true }).crashlytics, 'sem resposta de idade: sem relatório de travamento');
check(firebaseState({ age: '13a17', statsOn: true }).crashlytics, '13 a 17: relatório de travamento ligado');

console.log('Liga e desliga nos plugins');
{
  const f = fakePlugins();
  const fb = createFirebase({ plugins: () => f.plugins, native: () => true });
  fb.sync({ age: '18mais', statsOn: true });
  check(last(f.calls, 'an.setEnabled')?.enabled === true && last(f.calls, 'cr.setEnabled')?.enabled === true, 'adulto com estatísticas: os dois ligados');
  check(['AD_STORAGE', 'AD_USER_DATA', 'AD_PERSONALIZATION'].every((t) => consent(f.calls, t) === 'DENIED'), 'nada de dado pra anúncio, nem pra adulto');
  check(consent(f.calls, 'ANALYTICS_STORAGE') === 'GRANTED', 'armazenamento de estatística liberado');
  fb.sync({ age: 'menos13', statsOn: true });
  check(last(f.calls, 'an.setEnabled')?.enabled === false && consent(f.calls, 'ANALYTICS_STORAGE') === 'DENIED', 'trocou pra menos de 13: Analytics desliga');
  check(last(f.calls, 'cr.setEnabled')?.enabled === false && f.calls.some(([n]) => n === 'cr.deleteUnsent'), 'e o Crashlytics também, descartando o que não foi');
  check(f.calls.some(([n]) => n === 'an.reset'), 'e apaga o que tinha do aparelho');
  fb.sync({ age: '18mais', statsOn: false });
  check(last(f.calls, 'cr.setEnabled')?.enabled === false && f.calls.some(([n]) => n === 'cr.deleteUnsent'), 'estatísticas desligadas: Crashlytics para e descarta o que não foi');
}

console.log('Fora do app e com plugin quebrado');
{
  const f = fakePlugins();
  const fb = createFirebase({ plugins: () => f.plugins, native: () => false });
  fb.sync({ age: '18mais', statsOn: true });
  check(!fb.report(new Error('x')) && f.calls.length === 0, 'no navegador não chama nada');
  const b = fakePlugins({ broken: true });
  const fb2 = createFirebase({ plugins: () => b.plugins, native: () => true });
  let ok = true;
  try { fb2.sync({ age: '18mais', statsOn: true }); fb2.report(new Error('y')); } catch { ok = false; }
  check(ok, 'APK sem google-services.json: erro do plugin não trava o jogo');
  const fb3 = createFirebase({ plugins: () => ({}), native: () => true });
  try { fb3.sync({ age: '18mais', statsOn: true }); fb3.report(new Error('z')); check(true, 'APK antigo sem os plugins: segue normal'); } catch { check(false, 'APK antigo sem os plugins: segue normal'); }
}

console.log('Erros do jogo');
{
  const frames = parseStack('TypeError: x is undefined\n    at render (https://localhost/app.js?v=2:120:9)\n    at https://localhost/net.js:33:5\n    lixo');
  check(frames.length === 2 && frames[0].fileName === 'app.js' && frames[0].lineNumber === 120 && frames[0].functionName === 'render', 'lê a pilha do WebView');
  check(frames[1].fileName === 'net.js' && frames[1].functionName === '(anônima)', 'função sem nome');
  const f = fakePlugins();
  const fb = createFirebase({ plugins: () => f.plugins, native: () => true });
  const err = new Error('quebrou');
  check(fb.report(err) && !fb.report(err), 'o mesmo erro vai uma vez só');
  const rec = last(f.calls, 'cr.record');
  check(rec.message === 'quebrou' && Array.isArray(rec.stacktrace), 'manda mensagem e pilha');
  for (let i = 0; i < 20; i++) fb.report(new Error(`e${i}`));
  check(f.calls.filter(([n]) => n === 'cr.record').length === 10, 'no máximo 10 por sessão');
  check(fb.report('texto') === false, 'depois do limite, para');
  const f2 = fakePlugins();
  const off = createFirebase({ plugins: () => f2.plugins, native: () => true });
  off.sync({ age: '18mais', statsOn: false });
  check(!off.report(new Error('w')) && !f2.calls.some(([n]) => n === 'cr.record'), 'com estatísticas desligadas, não manda erro');
  const long = fakePlugins();
  const fl = createFirebase({ plugins: () => long.plugins, native: () => true });
  fl.report('x'.repeat(500));
  check(last(long.calls, 'cr.record').message.length === 200, 'mensagem longa é cortada');
}

console.log('Sem dado da partida no relatório');
{
  const m = cleanMessage(`Unexpected token 'o', "{"nome":"Ana","palavra":"pizza"}" is not valid JSON`);
  check(!m.includes('Ana') && !m.includes('pizza'), 'texto entre aspas some da mensagem');
  check(!cleanMessage('falhou em https://jubartgames.github.io/migue_impostor/#s=ABC&k=chave').includes('chave'), 'endereço com a chave da sala some');
}

console.log('Erros pegos sozinhos e estado inicial');
{
  const f = fakePlugins();
  const listeners = {};
  const target = { addEventListener: (t, cb) => { listeners[t] = cb; } };
  const fb = createFirebase({ plugins: () => f.plugins, native: () => true });
  fb.watchErrors(target);
  listeners.error({ error: new Error('tela quebrou') });
  listeners.unhandledrejection({ reason: new Error('promessa quebrou') });
  const recs = f.calls.filter(([n]) => n === 'cr.record').map(([, o]) => o.message);
  check(recs.includes('tela quebrou') && recs.includes('promessa quebrou'), 'erro e promessa rejeitada viram relatório');
  const f2 = fakePlugins();
  const fb2 = createFirebase({ plugins: () => f2.plugins, native: () => true, statsOn: false });
  check(!fb2.report(new Error('antes da idade')), 'estatísticas desligadas valem antes do primeiro sync');
  const f3 = fakePlugins();
  const fb3 = createFirebase({ plugins: () => f3.plugins, native: () => true });
  fb3.sync({ age: 'menos13', statsOn: true });
  fb3.sync({ age: 'menos13', statsOn: true });
  check(f3.calls.filter(([n]) => n === 'an.reset').length === 1, 'apaga os dados do Analytics uma vez, não a cada abertura');
}

console.log(fails ? `\n${fails} falha(s)` : '\nTudo certo');
process.exit(fails ? 1 : 0);
