// Roda os testes, um arquivo por vez, com limite de tempo e um resumo no fim.
// Um arquivo que falha ou trava não impede os outros de rodar.
//
//   node tests/run.mjs            todos (unit e depois e2e)
//   node tests/run.mjs unit       só os rápidos, sem Chrome
//   node tests/run.mjs e2e        só o jogo no Chrome
//   node tests/run.mjs juiz rules arquivos escolhidos (nome sem .mjs)
//
// TEST_TIMEOUT=600 muda o limite de cada arquivo (em segundos).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

export const GROUPS = {
  // Regras, conteúdo, build e serviços com falsos locais. Sem Chrome; segundos.
  unit: ['versao', 'i18n', 'contrast', 'words', 'rules', 'local', 'native', 'site-build', 'metrics', 'monetize', 'firebase', 'transport', 'transport-supabase'],
  // O jogo inteiro no Chrome, com um anfitrião e vários jogadores.
  e2e: ['e2e', 'sala-queda', 'juiz', 'parecida', 'injecao', 'site'],
};
const LIMIT = { unit: 120, e2e: 420 };

const args = process.argv.slice(2);
const files = args.length ? args.flatMap((a) => GROUPS[a] ?? [a]) : [...GROUPS.unit, ...GROUPS.e2e];
const groupOf = (f) => (GROUPS.e2e.includes(f) ? 'e2e' : 'unit');

function runFile(name) {
  const limit = (Number(process.env.TEST_TIMEOUT) || LIMIT[groupOf(name)]) * 1000;
  const started = Date.now();
  return new Promise((resolve) => {
    // Grupo de processos próprio: no limite de tempo, morre junto o Chrome que o teste abriu.
    const child = spawn(process.execPath, [join(here, `${name}.mjs`)], { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    let out = '';
    const keep = (chunk) => {
      process.stdout.write(chunk);
      out += chunk;
    };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
    }, limit);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({
        name,
        ok: code === 0 && !timedOut,
        timedOut,
        passed: (out.match(/✓/g) || []).length,
        failed: (out.match(/✗/g) || []).length,
        secs: Math.round((Date.now() - started) / 1000),
      });
    });
  });
}

const results = [];
for (const name of files) {
  console.log(`\n━━━ ${name} ━━━`);
  results.push(await runFile(name));
}

console.log('\n━━━ resumo ━━━');
for (const r of results) {
  const status = r.ok ? 'ok   ' : r.timedOut ? 'TEMPO' : 'FALHA';
  console.log(`${status} ${r.name.padEnd(20)} ${String(r.passed).padStart(4)} ✓ ${String(r.failed).padStart(3)} ✗ ${String(r.secs).padStart(4)}s`);
}
const bad = results.filter((r) => !r.ok);
console.log(bad.length ? `\n${bad.length} de ${results.length} arquivo(s) com problema.` : `\nTodos os ${results.length} arquivos passaram.`);
process.exit(bad.length ? 1 : 0);
