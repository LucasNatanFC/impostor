// Firebase só no app Android: Crashlytics (travamentos e erros do jogo) e Analytics (uso geral).
// No navegador e nos testes nada daqui roda. As salas continuam no Supabase, e os eventos do
// jogo (rodadas, oferta) continuam em app_events: o Analytics fica só com o que ele já mede
// sozinho (instalações, quem volta, tempo de uso, versão), sem evento repetido.
//
// Privacidade (ECA Digital e regras do Google para menores):
// - nunca coleta o ID de publicidade nem manda sinais pra anúncio personalizado (AndroidManifest.xml);
// - o Analytics começa desligado e só liga depois da pergunta de idade, pra quem tem 13 anos ou mais;
// - menos de 13 anos ou sem resposta: Analytics e Crashlytics desligados (LGPD, art. 14);
// - "Não enviar estatísticas de uso" desliga o Analytics e o Crashlytics juntos.
// Nada aqui pode travar o jogo: plugin ausente ou com erro é ignorado.

const MAX_ERRORS = 10; // erros do jogo mandados por sessão (o mesmo erro só uma vez)

export function firebaseState({ age, statsOn }) {
  const teen = age === '13a17' || age === '18mais';
  const on = !!statsOn && teen;
  return { analytics: on, crashlytics: on };
}

// Pilha de erro do Chrome/WebView ("at fn (arquivo:linha:coluna)") no formato do plugin.
export function parseStack(stack) {
  const frames = [];
  for (const line of String(stack || '').split('\n').slice(0, 30)) {
    const m = line.match(/^\s*at\s+(?:(.*?)\s+\()?(.*?):(\d+):(\d+)\)?\s*$/);
    if (!m) continue;
    const fileName = m[2].replace(/[?#].*$/, '').split('/').pop() || m[2];
    frames.push({ functionName: (m[1] || '(anônima)').slice(0, 100), fileName: fileName.slice(0, 100), lineNumber: Number(m[3]), columnNumber: Number(m[4]) });
  }
  return frames;
}

// Tira da mensagem o que pode ter dado da partida: texto entre aspas (o JSON.parse cita o conteúdo,
// que pode ter nomes e palavras) e endereços (o # do convite tem a chave da sala).
export function cleanMessage(msg) {
  return String(msg || 'erro sem mensagem')
    .replace(/https?:\/\/\S+/g, '<url>')
    .replace(/["'`][\s\S]*["'`]/, '"…"') // da primeira aspa até a última (aspas dentro de aspas)
    .slice(0, 200);
}

export function createFirebase({ plugins = () => ({}), native = () => false, statsOn = true } = {}) {
  const get = (name) => (native() ? plugins()?.[name] || null : null);
  const safe = (fn) => { try { const p = fn(); p?.catch?.(() => {}); } catch { /* plugin ausente ou antigo */ } };
  let crashOn = !!statsOn; // vale desde a abertura, antes da pergunta de idade
  let analyticsOn = null; //  último estado mandado ao plugin (null = ainda não mandou)
  const sent = new Set();

  // Liga ou desliga conforme a faixa de idade e a escolha de enviar estatísticas.
  function sync({ age, statsOn: stats }) {
    const st = firebaseState({ age, statsOn: stats });
    const an = get('FirebaseAnalytics');
    if (an) {
      // Modo de consentimento: nada de dado pra anúncio, pra ninguém.
      for (const type of ['AD_STORAGE', 'AD_USER_DATA', 'AD_PERSONALIZATION']) safe(() => an.setConsent({ type, status: 'DENIED' }));
      safe(() => an.setConsent({ type: 'ANALYTICS_STORAGE', status: st.analytics ? 'GRANTED' : 'DENIED' }));
      safe(() => an.setEnabled({ enabled: st.analytics }));
      // Desligou agora (ou primeira vez desligado): apaga o que o aparelho tinha guardado.
      if (!st.analytics && analyticsOn !== false) safe(() => an.resetAnalyticsData());
    }
    const cr = get('FirebaseCrashlytics');
    if (cr) {
      safe(() => cr.setEnabled({ enabled: st.crashlytics }));
      if (!st.crashlytics) safe(() => cr.deleteUnsentReports());
    }
    crashOn = st.crashlytics;
    analyticsOn = st.analytics;
    return st;
  }

  // Erro de JavaScript que não derruba o app, mas trava uma tela: vai pro Crashlytics como "não fatal".
  function report(err) {
    const cr = get('FirebaseCrashlytics');
    if (!cr || !crashOn || sent.size >= MAX_ERRORS) return false;
    const message = cleanMessage(err?.message || err);
    const stack = parseStack(err?.stack);
    const key = `${message}@${stack[0]?.fileName || ''}:${stack[0]?.lineNumber || ''}`;
    if (sent.has(key)) return false;
    sent.add(key);
    safe(() => cr.recordException(stack.length ? { message, stacktrace: stack } : { message }));
    return true;
  }

  function watchErrors(target = globalThis) {
    if (!native()) return;
    target.addEventListener?.('error', (e) => report(e?.error || e?.message));
    target.addEventListener?.('unhandledrejection', (e) => report(e?.reason));
  }

  return { sync, report, watchErrors };
}
