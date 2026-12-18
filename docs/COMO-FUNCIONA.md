# Como o Migué funciona

Um guia em linguagem simples, com desenhos, para entender o jogo por dentro: o que acontece quando alguém toca num botão, como os celulares conversam, onde fica cada parte do código e como uma mudança sai do computador e chega no celular das pessoas.

> Os desenhos usam [Mermaid](https://mermaid.js.org). O GitHub mostra os diagramas direto nesta página.

**Sumário**

1. [A ideia em uma frase](#1-a-ideia-em-uma-frase)
2. [As peças e quem conversa com quem](#2-as-peças-e-quem-conversa-com-quem)
3. [Onde fica cada coisa no código](#3-onde-fica-cada-coisa-no-código)
4. [O que acontece quando o app abre](#4-o-que-acontece-quando-o-app-abre)
5. [O que acontece quando alguém toca num botão](#5-o-que-acontece-quando-alguém-toca-num-botão)
6. [Uma rodada com QR code, passo a passo](#6-uma-rodada-com-qr-code-passo-a-passo)
7. [As fases de uma rodada](#7-as-fases-de-uma-rodada)
8. [Jogando num celular só](#8-jogando-num-celular-só)
9. [Como os celulares se conectam](#9-como-os-celulares-se-conectam)
10. [Do código até o celular das pessoas](#10-do-código-até-o-celular-das-pessoas)
11. [Como sabemos que nada quebrou](#11-como-sabemos-que-nada-quebrou)
12. [Palavras que aparecem aqui](#12-palavras-que-aparecem-aqui)

---

## 1. A ideia em uma frase

Todo mundo recebe a mesma palavra no celular, menos o impostor. O **celular de quem cria a sala é o "chefe" da partida**: é ele que sorteia a palavra e o impostor e manda uma carta secreta para cada pessoa. **Não existe servidor do Migué**: os celulares só usam um serviço de mensagens para conversar entre si.

---

## 2. As peças e quem conversa com quem

```mermaid
flowchart TB
    subgraph Roda["📱 Celulares na roda"]
        A["<b>Anfitrião</b><br/>quem criou a sala<br/>é o chefe da partida"]
        B["<b>Convidado</b><br/>entrou pelo QR code<br/>no app ou no site"]
        C["<b>Convidado</b>"]
    end

    M[("<b>📨 Serviço de mensagens</b><br/>Supabase Realtime ou MQTT de reserva<br/><i>só repassa, não consegue ler nada</i>")]

    A <-- "mensagens trancadas" --> M
    B <-- "mensagens trancadas" --> M
    C <-- "mensagens trancadas" --> M

    Apoio["<b>Serviços de apoio</b> (só no app, fora da partida)<br/>Firebase: relatório de erros<br/>Supabase: uso do app e configuração remota<br/>AdMob e RevenueCat: anúncios e compra"]
    A -. "usa" .-> Apoio
```

Em palavras:

- **Anfitrião:** cria a sala, mostra o QR code e decide tudo (sorteio, votação, resultado).
- **Convidado:** aponta a câmera para o QR code e entra. Pode estar no app ou só no navegador, sem instalar nada.
- **Serviço de mensagens:** funciona como um carteiro. Leva as mensagens de um celular para o outro, mas elas vão **trancadas** (criptografadas), e ele não consegue ler a palavra, o papel nem o voto de ninguém.
- **Serviços de apoio:** relatório de erros, contagem de uso (sem nome nem palavra), configuração remota (por exemplo, quantas pessoas jogam de graça) e loja. Não participam da partida.

---

## 3. Onde fica cada coisa no código

O código está em `src/`, separado em **três andares**. Cada andar só pode usar o que está abaixo dele.

```mermaid
flowchart TB
    M["<b>src/main.js</b><br/>a porta de entrada"]
    A["<b>src/app/</b> — a interface<br/>telas, botões, menus e o fluxo de cada modo"]
    S["<b>src/services/</b> — os serviços<br/>conexão, criptografia, loja, anúncios,<br/>relatório de erros, ponte com o celular"]
    G["<b>src/game/</b> — as regras do jogo<br/>sorteio, votos, placar, palavras<br/><i>não sabe que existe tela nem internet</i>"]

    M --> A --> S --> G
    A --> G
```

| Andar | Pasta | Analogia | Exemplos |
| --- | --- | --- | --- |
| Interface | `src/app/` | o salão do restaurante: o que a pessoa vê e toca | tela da votação, menu, botão "Criar sala" |
| Serviços | `src/services/` | a cozinha e os fornecedores | conexão da sala, criptografia, AdMob |
| Regras | `src/game/` | o livro de receitas | quem ganhou, quantos pontos, qual palavra sortear |

**Por que separar assim?** As regras não dependem de tela nem de internet, então dá para testá-las em segundos, sem abrir navegador. Se um dia a tela mudar inteira, as regras continuam iguais.

### Dentro da interface (`src/app/`)

```mermaid
flowchart LR
    E["<b>events.js</b><br/>escuta os toques"]
    H["<b>host.js</b><br/>fluxo do anfitrião"]
    P["<b>player.js</b><br/>fluxo do convidado"]
    LG["<b>local-game.js</b><br/>fluxo do celular só"]
    ST["<b>state.js</b><br/>a memória do jogo (S)"]
    R["<b>render.js</b><br/>desenha a tela"]
    V["<b>views/</b><br/>as telas"]
    MS["<b>menus.js · sheets.js · premium.js</b><br/>menus, confirmações e loja"]

    E --> H & P & LG & MS
    H & P & LG --> ST
    ST --> R
    R --> V
```

| Arquivo | O que faz, em uma linha |
| --- | --- |
| `events.js` | escuta todos os toques, digitações e o "segurar para ver a carta" |
| `host.js` | tudo o que o anfitrião faz: criar sala, sortear, abrir votação, revelar |
| `player.js` | tudo o que o convidado faz: entrar, receber a carta, votar, chutar a palavra |
| `local-game.js` | as ações do modo num celular só |
| `state.js` | a memória do jogo: em que tela está, quem está na sala, qual a carta |
| `render.js` | redesenha a tela a partir da memória |
| `views/` | o desenho de cada tela (início, sala, rodada, votação, resultado...) |
| `menus.js`, `sheets.js` | menus e janelas de confirmação ("Encerrar a sala?") |
| `premium.js`, `views/limits.js` | o Migué Completo: oferta, compra, vídeo com prêmio e limites da versão grátis |
| `timer.js` | o cronômetro da rodada |
| `age.js` | a pergunta de idade na primeira abertura do app |
| `core.js` | ferramentas pequenas usadas por todos (guardar no celular, tratar texto) |

---

## 4. O que acontece quando o app abre

Ao abrir, o `src/main.js` decide para qual tela ir. Ele segue esta ordem:

```mermaid
flowchart TD
    Start(["📱 App ou site abre"]) --> Age{{"App Android e a idade<br/>ainda não foi respondida?"}}
    Age -- sim --> AskAge["Pergunta a faixa de idade"] --> Link
    Age -- não --> Link{{"Abriu por um link de convite?"}}

    Link -- "sim, link com defeito" --> Bad["Tela de convite inválido"]
    Link -- "sim" --> Guest["Entra como <b>convidado</b>"]
    Link -- não --> Host{{"Criou uma sala neste celular<br/>há menos de 12 horas?"}}

    Host -- sim --> BackHost["Volta para a sala<br/>como <b>anfitrião</b>"]
    Host -- não --> Was{{"Jogava como convidado<br/>há menos de 3 horas?"}}

    Was -- sim --> BackGuest["Volta para a sala<br/>como <b>convidado</b>"]
    Was -- não --> Local{{"Tem partida de celular só<br/>pela metade?"}}

    Local -- sim --> BackLocal["Volta para a partida"]
    Local -- não --> Home(["🏠 Tela inicial"])
```

Isso faz o jogo **aguentar quedas**: se a tela apaga, o app fecha ou a internet cai, a pessoa volta exatamente de onde parou.

> No **site** (o endereço que abre quando alguém escaneia o QR sem ter o app) só existe o caminho de convidado. Criar sala e jogar num celular só ficam no app.

---

## 5. O que acontece quando alguém toca num botão

O jogo inteiro funciona com o mesmo ciclo, sempre na mesma ordem:

```mermaid
flowchart TB
    T(["👆 Toque no botão"]) --> E["<b>events.js</b><br/>descobre qual botão foi (data-act)"]
    E --> F["<b>Função do fluxo</b><br/>host.js, player.js ou local-game.js"]
    F <-- "pergunta e recebe a resposta" --> G["<b>Regras do jogo</b><br/>src/game/"]
    F --> S["<b>Atualiza a memória S</b>"]
    S --> R["<b>render()</b><br/>escolhe a tela da vez e redesenha"]
    R --> Tela(["🖥️ Tela nova"])
    F -. "se for o anfitrião" .-> Pub["<b>Avisa os outros celulares</b><br/>publica o estado da sala"]
```

Exemplo: o anfitrião toca em **Abrir votação**.

1. `events.js` vê que o botão tem `data-act="vote-open"` e chama a função do anfitrião.
2. `host.js` muda a rodada para a fase de votação.
3. A memória `S` é atualizada e `render()` desenha a tela de votação.
4. O anfitrião publica o novo estado da sala; os convidados recebem e também passam para a tela de votação.

> **Detalhe que ajuda quem digita:** quando a tela é redesenhada, o `render()` guarda o que a pessoa estava escrevendo e onde estava o cursor, e devolve tudo no lugar.

---

## 6. Uma rodada com QR code, passo a passo

**Parte 1: entrar na sala e receber a carta**

```mermaid
sequenceDiagram
    autonumber
    actor Ana as 📱 Ana (anfitriã)
    participant M as 📨 Mensagens
    actor Bia as 📱 Bia (convidada)

    Ana->>Ana: Cria a sala e mostra o QR code
    Note over Ana: A chave da sala vai só no QR code
    Bia->>Bia: Escaneia o QR e escreve o nome
    Bia->>M: Quero entrar (trancado)
    M->>Ana: repassa
    Ana->>M: Estado da sala: quem está e as opções
    M->>Bia: repassa
    Ana->>Ana: Começar rodada: sorteia palavra,<br/>impostor e quem começa
    Ana->>M: Carta da Bia (trancada só para a Bia)
    M->>Bia: repassa
    Bia->>Bia: Segura o papel para ver a carta
```

**Parte 2: dicas, votação e revelação**

```mermaid
sequenceDiagram
    autonumber
    actor Ana as 📱 Ana (anfitriã)
    participant M as 📨 Mensagens
    actor Bia as 📱 Bia (convidada)

    Note over Ana,Bia: A roda fala as dicas em voz alta
    Ana->>M: Votação aberta
    M->>Bia: repassa
    Bia->>M: Voto (trancado só para a Ana)
    M->>Ana: repassa
    Ana->>Ana: Conta os votos
    Ana->>M: Resultado: quem a roda acusou
    M->>Bia: repassa
    opt O impostor foi pego
        Bia->>M: Chute da palavra (trancado)
        M->>Ana: repassa
        Ana->>Ana: Confere o chute
    end
    Ana->>M: Revelação: palavra, votos e placar
    M->>Bia: repassa
```

**Os quatro tipos de mensagem da sala:**

| Tipo | Quem manda | Para quem | O que leva |
| --- | --- | --- | --- |
| `state` | anfitrião | todos | como está a sala: quem entrou, fase da rodada, placar |
| `host` | anfitrião | todos | "estou online" ou "caí" |
| `card` | anfitrião | uma pessoa | a carta secreta daquela pessoa |
| `inbox` | convidado | anfitrião | entrar, votar, escrever a palavra (juiz), chutar, sair |

**Por que ninguém consegue espiar?** Cada carta é trancada com uma chave que só aquele celular tem. Os votos e os chutes voltam trancados só para o anfitrião. Nem o serviço de mensagens nem outra pessoa da sala consegue ler a carta ou o voto de alguém antes da revelação.

---

## 7. As fases de uma rodada

```mermaid
flowchart TB
    Start(("início")) --> J{{"Modo juiz ligado?"}}
    J -- sim --> C["<b>Juiz escolhendo</b><br/>choosing"]
    J -- não --> P
    C -- "juiz escreve a palavra" --> P["<b>Dicas</b><br/>playing"]
    P -- "Abrir votação" --> V["<b>Votação</b><br/>voting"]
    P -- "Revelar sem votar" --> X{{"Algum impostor<br/>pode chutar a palavra?"}}
    V -- "Revelar resultado" --> X
    X -- sim --> G["<b>Palpite do impostor</b><br/>guess"]
    X -- não --> R
    G -- "todos chutaram ou<br/>Mostrar a palavra agora" --> R["<b>Revelação</b><br/>reveal"]
    R --> Fim(("placar<br/>atualizado"))
```

| Fase | Nome no código | O que as pessoas fazem |
| --- | --- | --- |
| Juiz escolhendo | `choosing` | só no modo juiz: o juiz escreve a palavra no celular dele |
| Dicas | `playing` | cada um vê a carta e fala uma dica em voz alta |
| Votação | `voting` | cada um vota no celular em quem acha que é o impostor |
| Palpite | `guess` | o impostor pego tenta adivinhar a palavra para roubar a vitória |
| Revelação | `reveal` | todos veem a palavra, quem votou em quem e o placar |

---

## 8. Jogando num celular só

Sem internet e sem QR code: um único celular passa de mão em mão. As regras ficam em `src/game/local.js`, e tudo é guardado no próprio celular.

```mermaid
flowchart TD
    Setup["Escreve os nomes na ordem da roda<br/>e escolhe as opções"] --> Pass

    subgraph Cartas["Cada pessoa, uma de cada vez"]
        Pass["Tela: Passe o celular para Fulano"] --> Me["Fulano toca em Sou Fulano"]
        Me --> Hold["Segura o papel para ver,<br/>solta para esconder"]
        Hold --> Next{{"Falta alguém?"}}
        Next -- sim --> Pass
    end

    Next -- não --> Play["Dicas em voz alta<br/>com cronômetro, se escolheram"]
    Play --> How{{"Como votar?"}}
    How -- "no celular, escondido" --> VotePhone["O celular passa de novo<br/>e cada um circula um nome"]
    How -- "apontando o dedo" --> Point["Todos apontam juntos e<br/>alguém marca quem foi acusado"]
    VotePhone --> Guess["Impostor pego recebe o celular<br/>e chuta a palavra"]
    Point --> Guess
    Guess --> Reveal(["Revelação e placar"])
```

Fases no código: `pass` → `playing` → `voting` ou `pointing` → `guess` → `reveal`.

---

## 9. Como os celulares se conectam

```mermaid
flowchart TD
    New(["Anfitrião cria a sala"]) --> Try["Tenta o Supabase Realtime"]
    Try --> Ok{{"Respondeu em até 6 segundos?"}}
    Ok -- sim --> SB["Sala usa o Supabase"]
    Ok -- não --> MQ["Tenta os brokers MQTT de reserva<br/>e usa o primeiro que responder"]
    SB --> Invite["O serviço escolhido vai junto no convite"]
    MQ --> Invite
    Invite --> All(["Todos da sala usam o mesmo serviço"])
```

- O resto do app não sabe qual serviço está por baixo: ele só fala com `src/services/transport.js`, que esconde essa diferença.
- **Se a conexão cai**, o app tenta de novo sozinho e mostra "Sem conexão. Tentando de novo…". Ao voltar, recebe o último estado da sala e a própria carta.
- **Se o celular do anfitrião some**, os convidados veem um aviso. Depois de 90 segundos, o aviso pede para ele abrir o Migué de novo, e a rodada continua de onde parou.

---

## 10. Do código até o celular das pessoas

O mesmo código vira três coisas: o **site do convite**, o **APK de teste** e o **pacote da loja**. Cada um sai de uma branch do GitHub.

```mermaid
flowchart TB
    Dev["💻 Mudança no código, numa branch"] --> PR["Pull request"]
    PR --> Checks{{"✔ Verificação automática<br/>lint, tipos e testes"}}
    Checks --> Main["Branch <b>main</b>"]

    Main --> BSite["Branch <b>site</b>"]
    Main --> BApk["Branch <b>apk-teste</b>"]
    Main --> BLoja["Branch <b>loja</b>"]

    BSite -- "testes e build-site.mjs" --> Site(["🌐 Site do convite<br/>migue-impostor.web.app"])
    BApk -- "testes, build-web.mjs<br/>e Gradle" --> Apk(["📦 APK de teste<br/>anúncios de teste"])
    BLoja -- "testes, build-web.mjs<br/>com MIGUE_LOJA=1" --> Loja(["🏪 Pacote da Play Console<br/>anúncios reais"])
```

| O que sai | Script que monta | O que muda nessa cópia |
| --- | --- | --- |
| Site do convite | `tools/build-site.mjs` → `site-dist/` | só deixa entrar como convidado, em qualquer endereço |
| App (APK de teste) | `tools/build-web.mjs` → `www/` | nada: anúncios de teste do Google |
| Pacote da loja | `tools/build-web.mjs` com `MIGUE_LOJA=1` → `www/` | troca para os anúncios reais **só na cópia**; o código no repositório continua com anúncios de teste |

> O jogo **não tem etapa de compilação**: os scripts só copiam a página e a pasta `src/` para o lugar certo. O navegador e o app leem os mesmos arquivos que estão no repositório.

---

## 11. Como sabemos que nada quebrou

```mermaid
flowchart TD
    Cmd(["npm run check"]) --> Lint["<b>1. Lint</b> (ESLint)<br/>nome errado, variável esquecida,<br/>comparação perigosa"]
    Lint --> Types["<b>2. Tipos</b> (TypeScript lendo o JavaScript)<br/>nos arquivos marcados com // @ts-check"]
    Types --> Run["<b>3. Testes</b> (tests/run.mjs)<br/>um arquivo por vez, com tempo-limite"]
    Run --> Unit["<b>Rápidos</b> — npm run test:unit<br/>regras, palavras, build, serviços<br/>poucos segundos, sem navegador"]
    Run --> E2E["<b>Jogo inteiro</b> — npm run test:e2e<br/>abre um anfitrião e vários<br/>convidados no Chrome e joga"]
    Unit --> Sum(["Resumo: quem passou e quem falhou"])
    E2E --> Sum
```

| Comando | Quando usar | Quanto tempo |
| --- | --- | --- |
| `npm run test:unit` | a cada mudança pequena | segundos |
| `npm run test:e2e` | antes de abrir um pull request | cerca de 1 minuto |
| `npm run check` | antes de enviar; é o mesmo que o GitHub roda em cada pull request | cerca de 1 minuto |
| `node tests/run.mjs juiz` | para rodar só um teste | depende do teste |

O teste do jogo inteiro simula uma noite de verdade: entra pelo convite, sorteia, vota, erra, acerta, empata, recarrega a página no meio, tira alguém da sala, testa o modo juiz e a palavra parecida, e confere que **ninguém consegue espiar** as cartas e os votos pelo serviço de mensagens.

---

## 12. Palavras que aparecem aqui

| Palavra | O que quer dizer |
| --- | --- |
| **Anfitrião** | quem criou a sala; o celular dele é o "chefe" da partida |
| **Convidado** | quem entrou pelo QR code |
| **Broker / serviço de mensagens** | o "carteiro" que leva mensagens entre os celulares (Supabase Realtime ou MQTT) |
| **Cifrar / criptografar** | trancar a mensagem para que só quem tem a chave consiga ler |
| **Estado (`S`)** | a memória do jogo naquele momento: tela, sala, rodada, carta |
| **Render** | redesenhar a tela a partir do estado |
| **Módulo** | um arquivo de código com uma responsabilidade só |
| **Build** | juntar os arquivos para virar site ou app (aqui, só copiar) |
| **Branch** | uma linha de trabalho separada no Git |
| **Pull request** | o pedido para juntar uma branch na `main`, onde o código é revisado e testado |
| **CI** | os testes que o GitHub roda sozinho a cada mudança |
| **Lint** | um corretor automático que aponta erros comuns no código |
| **Capacitor** | a ferramenta que transforma o site em app Android e iOS |

---

**Para ir mais fundo:** [ARQUITETURA.md](ARQUITETURA.md) (regras para mexer no código), [REFATORACAO.md](REFATORACAO.md) (a reorganização de dezembro de 2026), [DESIGN.md](DESIGN.md) (cores e fontes) e [PROXIMOS-PASSOS.md](PROXIMOS-PASSOS.md).
