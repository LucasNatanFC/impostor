# Refatoração da estrutura do código (dezembro de 2026)

Registro do que mudou na organização do código do Migué, por que mudou, como foi feito sem mudar o comportamento do jogo e o que se espera ganhar com isso.

- **Branch:** `ft-change_language`, a partir da `main` em `e9ebbbd` (pacote 11).
- **Data:** 18/12/2026.
- **Escopo:** só estrutura, ferramentas e testes. **Nenhuma regra, tela ou texto do jogo mudou.**
- **Motivo imediato:** preparar o código para receber o seletor de idioma (inglês). Para isso, os textos precisam estar em arquivos pequenos e separados por tela, e não num arquivo único de 3.600 linhas.

## Resumo

| | Antes | Depois |
| --- | --- | --- |
| Código da interface | 1 arquivo (`app.js`, 3.636 linhas) | 17 módulos em `src/app/` (média de 219 linhas, o maior com 814) e `src/main.js` (126) |
| Raiz do projeto | 15 arquivos `.js` misturados com páginas e documentos | só `sw.js` (precisa ficar na raiz) e `eslint.config.js` |
| Organização | regras, serviços e interface lado a lado | `src/game/`, `src/services/`, `src/app/`, com regra de dependência |
| Documentação técnica | `DESIGN.md` e `PROXIMOS-PASSOS.md` soltos na raiz | `docs/`, com `ARQUITETURA.md` (novo) e este documento |
| Verificação de código | nenhuma | ESLint, checagem de tipos opcional e `.editorconfig` |
| Testes | 16 comandos encadeados com `&&`; um travado parava todos | `tests/run.mjs`: um arquivo por vez, limite de tempo e resumo no fim |
| Testes no Node 26 | travavam ("connack timeout") | passam |
| CI em pull request | não havia (os testes só rodavam nas branches de build) | `checks.yml`: lint, tipos e testes em todo pull request e na `main` |
| Versão do Node | "Node 18+" no README; o CI usava 24 | Node 24 fixado em `.nvmrc` e `engines` |

## Antes

```
raiz/
  index.html, styles.css, sw.js, manifest.webmanifest, privacidade.html
  app.js                ← 3.636 linhas: estado, anfitrião, convidado, telas, menus,
                          loja, eventos e abertura, tudo junto
  rules.js, local.js, words.js, pairs.js, random.js
  net.js, transport.js, transport-supabase.js
  metrics.js, firebase.js, monetize.js, native.js, config.js
  vendor/
  DESIGN.md, PROXIMOS-PASSOS.md, README.md
  tests/, tools/, fonts/, icons/, android/, ios/ ...
```

Problemas que isso causava:

- **Mudança difícil de revisar.** Qualquer ajuste de tela, de regra de conexão ou de loja caía no mesmo arquivo. Um diff de tradução, que mexe em centenas de textos, seria ilegível.
- **Sem fronteiras.** Nada impedia uma regra do jogo de depender da tela ou da rede. A separação existia só por costume.
- **Estado global compartilhado.** Cerca de 30 variáveis `let` no topo do `app.js` (conexão, chaves, timers) podiam ser alteradas de qualquer ponto do arquivo.
- **Testes frágeis.** Um teste que travava parava a suíte inteira, sem resumo de quem passou. No Node 26, os testes que conectam o Node direto no broker MQTT local travavam.
- **Sem verificação em pull request.** Os testes só rodavam quando o código chegava nas branches que geram APK, pacote da loja ou site.

## Depois

```
raiz/
  index.html, styles.css, sw.js, manifest.webmanifest, privacidade.html   (servidos da raiz)
  src/
    main.js             entrada: abre o jogo no modo certo e liga o botão voltar do Android
    app/                interface, um módulo por assunto
      core.js  state.js  host.js  player.js  local-game.js  timer.js  age.js
      render.js  sheets.js  menus.js  premium.js  events.js
      views/  home.js  room.js  local.js  limits.js  screen.js
    game/               regras puras: rules, local, words, pairs, random
    services/           net, transport, transport-supabase, metrics, firebase,
                        monetize, native, config
    vendor/             MQTT.js, realtime-js, qrcode-generator
  docs/                 ARQUITETURA, DESIGN, PROXIMOS-PASSOS, REFATORACAO
  tests/                run.mjs (executor), mqtt-node.mjs, testes
  tools/                builds e conferências
  .editorconfig  .nvmrc  eslint.config.js  jsconfig.json
  .github/workflows/checks.yml
```

**Regra de dependência:** `main.js` → `app/` → `services/` → `game/`. O `game/` não importa nada de fora dele, e nada importa de `app/` além do próprio `app/` e do `main.js`. O mapa completo dos módulos está em [ARQUITETURA.md](ARQUITETURA.md).

## Como foi feito

A regra durante todo o trabalho foi **mover código sem reescrever código**. Cada passo foi conferido contra o comportamento original antes do seguinte.

### 1. Linha de base

A suíte completa rodou no código original antes de qualquer mudança. Assim apareceu o defeito do Node 26 (item 5), que já existia e não tinha relação com a refatoração.

### 2. Divisão do `app.js` por análise do código, não à mão

Um script leu a árvore sintática (`espree`) e a análise de escopo (`eslint-scope`) do `app.js` e:

1. separou as instruções de topo por faixa de linhas, seguindo as seções que o próprio arquivo já marcava (`// ---------- placar ----------`, `// Jogador` ...);
2. descobriu, para cada nome, quem declara e quem usa, e gerou sozinho os `import` e `export` de cada módulo;
3. achou as variáveis reatribuídas por mais de um módulo. Um módulo ES não pode reatribuir uma variável importada, então as 8 que estavam nesse caso (`net`, `roomKey`, `session`, `hostKey`, `hostPubSeen`, `pendingCard`, `lastHello`, `playAdult`) viraram campos de um objeto compartilhado, `rt`, em `state.js`. As outras continuam variáveis locais do módulo que as usa;
4. listou todo uso de outro módulo **durante o carregamento**, fora de funções. Como os módulos de `app/` se importam em ciclo, esse é o único ponto em que a ordem de carregamento pode quebrar. Só sobraram usos de `core.js`, que não importa nada de `app/` e por isso sempre carrega primeiro.

O resultado foi conferido pelo ESLint (`no-undef` e `no-unused-vars`): zero erros, ou seja, nenhum nome ficou sem import e nenhum import sobrou.

### 3. Comparação com o original

A suíte rodou nas duas versões, com o código original numa cópia separada do git (`git worktree`), e os resultados foram iguais em todos os arquivos. A única diferença de contagem (58 contra 57 checagens no `juiz.mjs`) vem do sorteio: uma checagem só roda quando o juiz sorteado não é o anfitrião (`tests/juiz.mjs`, linha 181). Rodando de novo, deu 58 no código novo.

### 4. Mudança de pastas

- Arquivos movidos com `git mv`, para o histórico de cada um continuar (`git log --follow`).
- Os imports relativos de 33 arquivos (código e testes) foram recalculados por script, a partir do mapa caminho antigo → caminho novo.
- Ajustados à mão: `index.html` (`src/main.js`), `tools/build-web.mjs` e `tools/build-site.mjs` (copiam `src/`), o workflow da loja (`src/services/config.js` dentro do `.aab`), os testes que leem arquivos pelo caminho e o README.

### 5. Testes no Node 26

Os testes que usam o cliente MQTT no Node travavam com "connack timeout". A causa: no Node 26, o caminho padrão do MQTT.js no Node (o pacote `ws`) não completa a conexão por WebSocket, enquanto por TCP e pelo WebSocket nativo do Node funciona. A correção ficou **só nos testes**: `tests/mqtt-node.mjs` liga `forceNativeWebSocket`, que é o mesmo caminho que o navegador já usa. O código do jogo não mudou.

### 6. Executor de testes

`tests/run.mjs` roda cada arquivo num processo próprio, com limite de tempo (2 min para os rápidos, 7 min para os do Chrome). No limite, mata o grupo de processos inteiro, inclusive o Chrome que o teste abriu. Foi necessário porque o `timeout` do sistema deixou um teste travado por 45 minutos.

## Verificação final

Feita com instalação limpa (`rm -rf node_modules && npm ci`):

| Verificação | Resultado |
| --- | --- |
| `npm run lint` (ESLint) | 0 erros, 1 aviso já existente (`firebase.js`, nome repetido em escopo interno); o aviso foi corrigido logo depois |
| `npm run typecheck` | ok (`src/game/random.js` e `src/services/config.js` com `// @ts-check`) |
| `npm test` (16 arquivos) | todos passaram; `npm run check` completo em 68 s |
| `node tools/build-web.mjs` (app) | ok: `www/` com `index.html` e `src/` |
| `MIGUE_LOJA=1 node tools/build-web.mjs` (loja) | ok: `testing: false` só na cópia de `www/`; o repositório continua com anúncios de teste |
| `node tools/build-site.mjs` (site do convite) | ok: só convidado; todos os imports de `src/` existem na cópia |
| No navegador | tela inicial, modo num celular só, menu, placar e retomada de partida salva, sem erro no console |

**Não verificado aqui:** o APK num celular de verdade (`npx cap sync` e Gradle) e a publicação do site no Firebase. Os dois rodam no CI das branches `apk-teste` e `site`, e vale olhar a primeira execução depois do merge.

## Ganhos esperados

| Ganho | Por quê |
| --- | --- |
| **Tradução mais simples** | cada tela está no próprio arquivo em `src/app/views/`: dá para extrair os textos para `t('chave')` tela por tela, com diffs pequenos |
| **Revisão de código mais fácil** | uma mudança de loja mexe em `premium.js`; uma de conexão, em `host.js`/`player.js`; o diff mostra o assunto pelo nome do arquivo |
| **Menos erros bobos** | o ESLint pega nome não declarado, variável sem uso e `==` antes de chegar no celular de alguém |
| **Erros pegos antes do merge** | o `checks.yml` roda em todo pull request, e não só quando o código chega nas branches de build |
| **Regras protegidas** | `game/` não depende de tela nem de rede: dá para testar no Node em segundos e reaproveitar (por exemplo, num servidor no futuro) |
| **Testes confiáveis e rápidos** | `npm run test:unit` em segundos para o dia a dia; um teste que trava não esconde o resultado dos outros |
| **Ambiente previsível** | Node 24 fixado; quem usar Node 26 também consegue rodar os testes |
| **Entrada de gente nova** | `docs/ARQUITETURA.md` explica onde fica cada coisa e as regras para mexer |

## Aderência às boas práticas

| Prática | Antes | Depois | Situação |
| --- | --- | --- | --- |
| Módulos pequenos, uma responsabilidade cada | ✗ arquivo único | ✓ 17 módulos por assunto | feito |
| Camadas com dependência num sentido só | ~ por costume | ✓ `app → services → game`, conferido em teste para o modo local | feito |
| Lógica separada da interface | ✓ já existia (`rules.js`, `local.js`) | ✓ agora visível nas pastas | feito |
| Lint automático | ✗ | ✓ ESLint 9 | feito |
| Tipos | ✗ | ~ TypeScript lendo JSDoc, ligado arquivo por arquivo | começado |
| Formatação comum entre editores | ✗ | ✓ `.editorconfig` | feito |
| Versão do ambiente fixa | ~ só no CI | ✓ `.nvmrc` e `engines` | feito |
| CI em pull request | ✗ | ✓ `checks.yml` | feito |
| Testes isolados, com tempo limite e resumo | ✗ | ✓ `tests/run.mjs` | feito |
| Testes rápidos separados dos lentos | ✗ | ✓ `test:unit` e `test:e2e` | feito |
| Documentação de arquitetura | ✗ | ✓ `docs/ARQUITETURA.md` | feito |
| Internacionalização | ✗ textos fixos em português | ✗ | próximo passo |
| Estado com dono claro | ✗ ~30 variáveis globais | ~ `S` e `rt` centralizados | parcial |
| Protocolo da sala versionado | ✗ espalhado | ✗ | planejado |
| Content-Security-Policy no WebView | ✗ | ✗ | planejado |
| Acessibilidade conferida com leitor de tela | ? | ? | planejado |

Legenda: ✓ atende · ~ atende em parte · ✗ não atende · ? não conferido.

Continua igual, e de propósito: **sem build e sem framework**. O jogo segue sendo módulos ES carregados direto pelo navegador e pelo WebView. Isso mantém o site e o app simples de publicar e de depurar, e nenhuma das práticas acima exigiu mudar essa escolha.

## Riscos e como reverter

- **Ordem de carregamento dos módulos.** É o único risco novo da divisão. Está coberto pela regra documentada em ARQUITETURA.md ("nada de usar outro módulo de `app/` no topo do arquivo") e pelos testes do Chrome, que abrem o jogo do zero.
- **Branches abertas a partir da `main` antiga.** Quem tiver mudanças em `app.js` vai ter conflito. O conteúdo está no módulo do assunto correspondente (tabela de módulos em ARQUITETURA.md); como os arquivos foram movidos com `git mv`, o Git ajuda a reaplicar mudanças nos arquivos que só mudaram de pasta.
- **Reverter:** a mudança é um conjunto de commits nesta branch; `git revert` dos commits volta à estrutura anterior sem perder o resto.

## Próximos passos

1. **Inglês:** feito nesta mesma branch: `src/i18n/` com `t('frase')`, seletor de idioma no menu e na tela inicial, palavras e pares em `content/pt/` e `content/en/` (veja "Idiomas" em ARQUITETURA.md). Loja, privacidade e prévia do link também já têm inglês; falta a revisão por alguém fluente antes de publicar.
2. Os itens de boas práticas ainda pendentes, em ordem, estão no fim de [ARQUITETURA.md](ARQUITETURA.md).
