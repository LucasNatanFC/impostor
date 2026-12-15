# Design do Impostor

**Post-its coloridos numa mesa de jogo.** O fundo é a mesa, sempre escura, na paleta Tríade neon da marca Migué (verde-néon `#7cff4f`, azul `#5b8cff` e rosa `#ff3d7a` sobre azul-noite `#0e1020`; as três cores ficam a 120° uma da outra no círculo cromático). A cor forte fica nos post-its e nos botões, nunca no fundo todo. Cada fase do jogo tem a cor de post-it dela, então dá pra saber em que momento a roda está só de olhar de longe pro celular de alguém.

Os concorrentes costumam ir de fundo preto com vermelho neon ("suspense") ou de cartoon saturado. O Impostor fica no meio: parece um jogo de mesa de verdade, de papel e caneta, e continua confortável depois de uma hora de jogo à noite.

## Por que assim

- **Mesa escura, mas não preta** (`#0e1020`, azul-noite). Preto puro com texto branco cria contraste excessivo e "borra" as letras pra muita gente. O texto é um quase branco levemente frio (`#f2f3fa`), nunca branco puro.
- **Cores fortes só em áreas pequenas.** Num fundo escuro, cores muito saturadas "vibram" e cansam a vista. Por isso os post-its usam tons pastel e a cor viva fica nos detalhes (botão principal, bolinha do jogador, "?" do logo).
- **Verde-néon pra ação e pro resultado, rosa pro impostor na mesa.** O verde é puxado pro amarelo (matiz 105°), longe do verde de WhatsApp, Spotify e Android (perto de 140°) e do visual de app de aposta. Na mesa, o impostor e os avisos de perigo são rosa, não vermelho: cerca de 8% dos homens confundem verde com vermelho, e o rosa continua diferente do verde pra eles. A caneta vermelha nos post-its continua, porque fica em cima de papel claro. Um estudo de 2024 na revista *Sensors* (Fan e colegas) achou o modo escuro melhor em ambiente com pouca luz, que é onde o jogo costuma acontecer.
- **Sem modo claro.** O fundo escuro é parte da marca, e o verde-néon some em fundo claro. O app fica escuro mesmo com o celular no modo claro.
- **A letra da marca nos títulos e botões, Atkinson no texto corrido.** Shantell Sans (a mesma letra do nome Migué) nas palavras, nomes, títulos das telas e das seções, botões e no logo; Atkinson Hyperlegible Next (feita pra leitura fácil, inclusive pra quem enxerga pouco) nas explicações, rótulos e textos pequenos.
- **Tela inicial com o É.** O É de sorriso nervoso (`icons/e-nervoso.png`) fica em cima do nome Migué, com "o jogo do impostor" no verde da marca.
- **Caras do É no jogo.** Na votação o É desconfiado espia no canto do papel. No resultado a cara muda pelo que aconteceu, igual pra toda a roda: nervoso na hora do palpite e quando a roda pegou só parte dos impostores, pego no flagra quando a roda acertou, assobiando quando o migué colou ou deu empate, rindo quando o impostor acertou a palavra e roubou a vitória (`icons/e-*.png`, feitas no Gemini a partir do É do ícone). A carta não tem cara, pra não entregar o impostor.
- **Contraste conferido por teste.** `tests/contrast.mjs` lê as cores desta folha e confere a WCAG 2.2: 4,5:1 pra texto normal, 3:1 pra texto grande, 7:1 pro texto principal. Roda junto com `npm test`.
- **Tudo dá pra tocar.** Botões, chips e links têm pelo menos 44 px de altura (o mínimo da Apple; o Material pede 48 dp nos principais, que é o que os botões grandes têm).
- **Movimento curto e com propósito:** o leque de post-its sendo distribuído na tela inicial, o círculo de caneta no voto e o post-it do impostor caindo na mesa na revelação. Quem ativa "reduzir movimento" no celular não vê nenhuma animação.
- **Quem pede mais contraste** (`prefers-contrast: more`) recebe texto secundário e contornos na cor do texto principal.
- **Palavras longas encolhem até caber** ("Otorrinolaringologista" fica numa linha só) em vez de quebrar no meio.

## Tokens

Ficam no começo de `styles.css`.

| Token | Cor | Uso |
| --- | --- | --- |
| `--bg` | `#0e1020` | mesa (fundo) |
| `--raise` | `#191c30` | menus que sobem de baixo |
| `--fg` / `--fg-2` | `#f2f3fa` / `#a3a7c2` | texto principal / secundário |
| `--cta` | `#7cff4f` | botão principal, chip marcado (menos na grade de temas, que marca com o post-it creme e um visto, porque verde, azul e rosa já dizem a fase do jogo), interruptor ligado |
| `--pop` | `#7cff4f` | frase do resultado ("A roda acertou!") |
| `--danger` | `#ff5c8f` | sair, encerrar, zerar |
| `--logo-q` | `#ff3d7a` | rosa do impostor na mesa |
| `--award` | `#8fb0ff` | título dos prêmios |

| Post-it | Cor | Onde aparece |
| --- | --- | --- |
| creme | `#fff1da` | sua carta, convite, avisos, a palavra na revelação |
| verde | `#c2ff9f` | votação e contagem de votos (o verde-néon da marca, claro) |
| azul | `#bcd0ff` | lista da roda, placar, palpites, carta do juiz (o azul da marca, claro) |
| rosa | `#ffa8c4` | quem era o impostor (o rosa da marca, claro) |
| branco | `#ffffff` | QR code |

Desde 13/12/2026 os post-its saem da própria Tríade neon (versões claras do verde, do azul e do rosa, mais um creme de papel), em vez do amarelo, menta, lilás, céu e pêssego de antes. Assim o jogo inteiro fala a mesma cor da marca.

No papel: caneta azul `--ink #1f2b6e` (texto), lápis `--ink-2 #4c4557` (texto menor), caneta vermelha `--red #a31c15` (o impostor), marca-texto `--hl #7cff4f` (o verde da marca, com texto `--hl-ink #0e1020`).

**Cor de cada jogador:** quem entra na sala ganha uma de 8 cores (`--p0` a `--p7`), a primeira que estiver livre. A bolinha aparece antes do nome na roda, na votação, na contagem, nos palpites e no placar, pra achar a pessoa rápido. A cor nunca é a única informação: o nome está sempre escrito ao lado.

## Ícone e imagem do convite

O ícone do Migué: no fundo escuro `#0e1020`, o É do nome vira o personagem, com sorriso nervoso e gotas de suor azuis, que é a cara de quem está dando migué. O acento é o verde da marca. A arte vem de `icons/e-nervoso.png` (recolorida de uma imagem feita no Gemini; o plano é redesenhar em vetor). A versão "maskable" (Android) deixa o personagem dentro do círculo central, então nada é cortado em ícone redondo.

`icons/share.png` (1200 × 630) é a imagem que aparece quando o link do jogo é mandado no WhatsApp e afins: o É de Migué, o nome Migué e "o jogo do impostor", tudo no centro porque alguns apps cortam a prévia num quadrado. O endereço dela em `index.html` precisa ser completo (com `https://`), senão o WhatsApp não acha a imagem; quem publicar o jogo em outro endereço troca ali.

Pra gerar tudo de novo depois de mudar as cores: `python3 tools/migue-icons.py` e depois `python3 tools/android-icons.py`. **Depois de mudar um ícone, aumente o `?v=` nos endereços** em `manifest.webmanifest` e `index.html`. Desde o Chrome 144, o Android só troca o ícone de quem já instalou o app se o endereço do ícone mudar.

## Referências

- Material Design, tema escuro: https://m2.material.io/design/color/dark-theme.html
- WCAG 2.2 (contraste e tamanho de alvo): https://www.w3.org/TR/WCAG22/
- Apple Human Interface Guidelines, acessibilidade: https://developer.apple.com/design/human-interface-guidelines/accessibility
- Fan e colegas (2024), *Sensors*: comparação de fadiga visual entre cores de texto no modo escuro.
- Atkinson Hyperlegible, Braille Institute: https://www.brailleinstitute.org/freefont/
