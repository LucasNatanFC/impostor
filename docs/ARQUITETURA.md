# Arquitetura do código

Como o código do Migué está organizado, as regras para mexer nele e o que ainda falta para seguir as boas práticas de um app de celular.

Para uma explicação em linguagem simples, com desenhos de fluxo, veja [COMO-FUNCIONA.md](COMO-FUNCIONA.md).

## Visão geral

O jogo é um site estático em JavaScript puro (módulos ES, sem framework e **sem build**). O mesmo código roda:

- no navegador (site do convite, no Firebase Hosting, só para convidado);
- dentro do app Android e iOS, pelo [Capacitor](https://capacitorjs.com) (`npm run cap:sync` copia tudo para `www/`).

Não há servidor próprio: o celular de quem cria a sala faz o papel de servidor e os celulares trocam mensagens cifradas pelo Supabase Realtime, com brokers MQTT de reserva.

## Pastas

```
index.html, styles.css, sw.js,          a página (servida da raiz: GitHub Pages, Firebase Hosting e o app)
manifest.webmanifest, privacidade.html
src/
  main.js        entrada: abre o jogo no modo certo e liga o botão voltar do Android
  app/           interface e fluxo do jogo (usa o DOM)
  game/          regras puras: rules, local, words, pairs, random. Rodam e são testadas no Node
  services/      conexão, criptografia, métricas, Firebase, loja, ponte com o app nativo, configuração
  vendor/        bibliotecas de terceiros (MQTT.js, realtime-js do Supabase, qrcode-generator)
docs/            DESIGN, ARQUITETURA, PROXIMOS-PASSOS
tests/           testes (run.mjs roda todos) e o servidor local
tools/           builds (www/ do app e site-dist/ do site), ícones e conferências da loja
fonts/, icons/   fontes e ícones
android/, ios/   projetos nativos do Capacitor
```

## Camadas e regra de dependência

```
src/main.js ─► src/app/ ─► src/services/ ─► src/game/
```

- `game/` não importa nada fora de `game/`: são só regras, sem tela, sem rede e sem DOM.
- `services/` pode importar `game/` (hoje só `random.js`) e `vendor/`.
- `app/` pode importar `services/` e `game/`.
- Nada importa de `app/`, a não ser o próprio `app/` e o `main.js`.

O teste `tests/local.mjs` confere que o modo num celular só (`game/local.js`) não puxa nada de `services/`, `vendor/` nem `app/`.

## Módulos de `src/app/`

| Módulo | O que faz |
| --- | --- |
| `core.js` | constantes (chaves do `localStorage`, tempos), elementos da página, `esc`, `store` e utilitários sem estado. Não importa nada de `app/` |
| `state.js` | o estado `S`, os serviços (métricas, Firebase, loja), o objeto `rt` com as variáveis da conexão e os eventos de rodada (`roundProps`, `trackEnd`) |
| `host.js` | anfitrião: cria a sala, sorteia a rodada, recebe votos e palpites, publica o estado e as cartas, placar |
| `player.js` | convidado: entra pelo convite, recebe estado e carta, manda voto, palavra do juiz e palpite (com reenvio até confirmar) |
| `local-game.js` | ações do modo num celular só (as regras ficam em `game/local.js`) |
| `timer.js` | cronômetro da rodada nos dois modos |
| `age.js` | pergunta de idade e idade pela Google Play |
| `views/home.js` | início, site, idade, convite e peças comuns (QR, lista de nomes, botões de opção) |
| `views/limits.js` | trancas do Migué Completo dentro das telas |
| `views/room.js` | telas da sala com QR: sala, rodada, votação, palpite, revelação, juiz e mensagens |
| `views/local.js` | telas do modo num celular só |
| `views/screen.js` | escolhe a tela da vez para cada modo (`currentView`) |
| `render.js` | `render()` (preserva o que a pessoa digitava e o foco), aviso de conexão, toast, ajuste de texto e do banner |
| `sheets.js` | folhas (menus e confirmações) em `<dialog>` |
| `premium.js` | oferta e compra do Migué Completo, vídeo com prêmio |
| `menus.js` | menus de opções, placar e confirmações da sala |
| `events.js` | os ouvintes de eventos da página (delegados no `#app`): o clique decide o que fazer pela `data-act` do botão |

### Estado

- `S` (em `state.js`) é o estado da tela: modo, sala, carta, votação. Mudou `S`, chame `render()`.
- `rt` (em `state.js`) guarda o que é da conexão e é trocado por mais de um módulo: `rt.net`, `rt.roomKey`, `rt.hostKey`... Um módulo ES não consegue reatribuir uma variável que importou, por isso elas ficam num objeto.
- Variável usada só dentro de um módulo continua `let` local nele.

### Ordem de carregamento

Os módulos de `app/` se importam em ciclo (a tela chama o fluxo e o fluxo chama `render`). Isso funciona porque **nenhum módulo usa, no carregamento, algo de outro módulo de `app/`**, só dentro de funções. A única exceção é `core.js`, que não importa nada de `app/` e por isso carrega primeiro. Ao criar um módulo, mantenha essa regra: nada de `const x = funcaoDeOutroModulo()` no topo do arquivo.

## Padrões do projeto

| Ferramenta | Para quê | Comando |
| --- | --- | --- |
| `.editorconfig` | UTF-8, LF, 2 espaços em qualquer editor | automático no editor |
| ESLint (`eslint.config.js`) | variável não declarada ou sem uso, `===`, `const` | `npm run lint` |
| TypeScript com JSDoc (`jsconfig.json`) | tipos sem build: só os arquivos com `// @ts-check` | `npm run typecheck` |
| Testes (`tests/run.mjs`) | um arquivo por vez, com limite de tempo e resumo | `npm test` |
| Testes rápidos | regras, palavras, build e serviços, sem Chrome | `npm run test:unit` |
| Testes do jogo | anfitrião e jogadores no Chrome | `npm run test:e2e` |
| Tudo junto | o que o CI roda em cada pull request (`.github/workflows/checks.yml`) | `npm run check` |
| `.nvmrc` | Node 24, o mesmo do CI | `nvm use` |

Para ligar a checagem de tipos num arquivo, ponha `// @ts-check` na primeira linha, descreva os parâmetros com JSDoc (veja `src/game/random.js`) e rode `npm run typecheck`.

## Próximos passos de boas práticas

Em ordem de prioridade:

1. **Idiomas (i18n).** Criar `src/i18n/` com `t('chave')`, tirar os textos de `src/app/views/` e de `game/rules.js`, e separar palavras e pares por idioma (`content/pt/`, `content/en/`), deixando em `game/words.js` e `game/pairs.js` só a lógica. O idioma da sala é o do anfitrião, e a dica do impostor viaja como id do tema, não como texto.
2. **Protocolo da sala num lugar só.** Um `services/protocol.js` com cada tipo de mensagem (`card`, `hello`, voto, palpite), como montar e como validar, e um número de versão. Na Play cada pessoa pode estar numa versão diferente do app.
3. **Tipos aos poucos.** Ligar `// @ts-check` primeiro nas regras puras (`game/rules.js`, `game/local.js`, `game/words.js`, `game/pairs.js`) e descrever `Round`, `Settings` e `Card` com `@typedef`.
4. **Telas sem estado global.** Fazer as `view*()` receberem os dados por parâmetro em vez de ler `S`, para testar telas no Node.
5. **Ações por mapa.** Trocar o `switch` de cerca de 40 ações em `app/events.js` por um mapa `{ acao: funcao }` que cada módulo preenche com as próprias ações.
6. **Segurança do WebView.** Content-Security-Policy no `index.html` (só `self`, Supabase e os brokers), mantendo o `esc()` em todo texto vindo de jogador.
7. **Acessibilidade.** Conferir com TalkBack e VoiceOver: rótulos dos botões de ícone, foco ao abrir folhas e anúncios do resultado com `aria-live`.
8. **Desempenho em celular fraco.** Medir com o Chrome DevTools em modo Android lento; `render()` troca o HTML inteiro, então vale atualizar só o que mudou nas telas que redesenham a cada segundo (cronômetro).
9. **Notas de versão.** A versão já tem fonte única (`APP_VERSION` em `services/config.js`, lida pelo Android e conferida por `tests/versao.mjs`); falta escrever as notas no `fastlane/` a cada envio para a loja.

### Já feito depois da reorganização

- **Aviso do lint zerado:** `firebase.js` tinha um nome repetido em escopo interno.
- **Versão num lugar só:** `APP_VERSION` em `src/services/config.js`. O `build.gradle` lê dali o nome da versão do Android, e `tests/versao.mjs` confere que `package.json` e o projeto do iOS têm o mesmo número.
- **Sem código repetido nas regras:** `cleanName`, `cleanWord` e `maxImpostors` existiam iguais em `app/core.js` e `game/local.js`; agora ficam só em `game/rules.js`.
