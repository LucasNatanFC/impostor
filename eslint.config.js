// Regras de código do Migué (ESLint 9, formato "flat config").
// Rodar: npm run lint   (corrigir o que dá sozinho: npm run lint -- --fix)
import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    // Código de terceiros, projetos nativos e pastas geradas pelo build ficam de fora.
    ignores: ['src/vendor/**', 'android/**', 'ios/**', 'www/**', 'site-dist/**', 'node_modules/**', 'tests/screens/**'],
  },
  js.configs.recommended,
  {
    // O jogo: roda no navegador e dentro do app (WebView do Capacitor).
    files: ['src/**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.browser },
    },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      'no-var': 'error',
      'prefer-const': ['error', { destructuring: 'all' }],
      eqeqeq: ['error', 'smart'],
      'no-implicit-globals': 'error',
      'no-shadow': ['warn', { builtinGlobals: false }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    files: ['sw.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.serviceworker } },
  },
  {
    // Testes e ferramentas: rodam no Node.
    files: ['tests/**/*.mjs', 'tools/**/*.mjs', 'eslint.config.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
    },
  },
];
