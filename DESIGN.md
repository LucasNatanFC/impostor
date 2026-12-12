# Design do Impostor

**Post-its coloridos numa mesa de jogo.** O fundo é a mesa: escura e neutra por padrão, clara quando o celular está no modo claro. A cor forte fica nos post-its e nos botões, nunca no fundo todo. Cada fase do jogo tem a cor de post-it dela, então dá pra saber em que momento a roda está só de olhar de longe pro celular de alguém.

Os concorrentes costumam ir de fundo preto com vermelho neon ("suspense") ou de cartoon saturado. O Impostor fica no meio: parece um jogo de mesa de verdade, de papel e caneta, e continua confortável depois de uma hora de jogo à noite.

## Por que assim

- **Mesa escura, mas não preta** (`#1b1823`). Preto puro com texto branco cria contraste excessivo e "borra" as letras pra muita gente. A recomendação do Material Design é um cinza escuro, e o texto aqui é um off-white quente (`#f4efe6`), nunca branco puro.
- **Cores fortes só em áreas pequenas.** Num fundo escuro, cores muito saturadas "vibram" e cansam a vista. Por isso os post-its usam tons pastel e a cor viva fica nos detalhes (botão principal, bolinha do jogador, "?" do logo).
- **Amarelo pra ação e pro resultado, vermelho só pro impostor.** Um estudo de 2024 na revista *Sensors* (Fan e colegas), sobre fadiga visual em telas no modo escuro, encontrou o texto vermelho como o mais cansativo e o amarelo como o menos cansativo, e o modo escuro como melhor em ambiente com pouca luz (que é onde o jogo costuma acontecer). O vermelho aparece pouco e em texto grande ou em cima de papel claro.
- **Modo claro automático.** Quem usa o celular no modo claro (de dia, ao ar livre) recebe a mesa lilás bem clara (`#f3f0fa`) e o botão principal violeta (`#5b3fd1`), porque amarelo some em fundo claro. Os post-its são os mesmos nos dois modos, então o jogo tem a mesma cara.
- **Escrita à mão só onde é "papel".** Shantell Sans nas palavras, nomes e títulos escritos nos post-its; Atkinson Hyperlegible Next (feita pra leitura fácil, inclusive pra quem enxerga pouco) em todo o resto.
- **Contraste conferido por teste.** `tests/contrast.mjs` lê as cores desta folha e confere a WCAG 2.2 nos dois modos: 4,5:1 pra texto normal, 3:1 pra texto grande, 7:1 pro texto principal. Roda junto com `npm test`.
- **Tudo dá pra tocar.** Botões, chips e links têm pelo menos 44 px de altura (o mínimo da Apple; o Material pede 48 dp nos principais, que é o que os botões grandes têm).
- **Movimento curto e com propósito:** o leque de post-its sendo distribuído na tela inicial, o círculo de caneta no voto e o post-it do impostor caindo na mesa na revelação. Quem ativa "reduzir movimento" no celular não vê nenhuma animação.
- **Quem pede mais contraste** (`prefers-contrast: more`) recebe texto secundário e contornos na cor do texto principal.
- **Palavras longas encolhem até caber** ("Otorrinolaringologista" fica numa linha só) em vez de quebrar no meio.

## Tokens

Ficam no começo de `styles.css`. Os da mesa mudam com o modo; os dos post-its não.

| Token | Escuro | Claro | Uso |
| --- | --- | --- | --- |
| `--bg` | `#1b1823` | `#f3f0fa` | mesa (fundo) |
| `--raise` | `#262131` | `#ffffff` | menus que sobem de baixo |
| `--fg` / `--fg-2` | `#f4efe6` / `#bcb4c9` | `#22203a` / `#57536c` | texto principal / secundário |
| `--cta` | `#ffd54a` | `#5b3fd1` | botão principal, chip marcado, interruptor ligado |
| `--pop` | `#ffe07a` | `#4b2fc4` | frase do resultado ("A roda acertou!") |
| `--danger` | `#ff8a7a` | `#b3221a` | sair, encerrar, zerar |

| Post-it | Cor | Onde aparece |
| --- | --- | --- |
| amarelo | `#ffe07a` | sua carta, convite, avisos, a palavra na revelação |
| menta | `#a3e9c4` | votação |
| lilás | `#d4c4ff` | lista da roda, palpites |
| céu | `#a9d3ff` | placar, carta do juiz |
| pêssego | `#ffc8a0` | contagem de votos |
| rosa | `#ffb7cf` | quem era o impostor |
| branco | `#fffdf7` | QR code |

No papel: caneta azul `--ink #1f2b6e` (texto), lápis `--ink-2 #4c4557` (texto menor), caneta vermelha `--red #a31c15` (o impostor), marca-texto `--hl #ffd54a`.

**Cor de cada jogador:** quem entra na sala ganha uma de 8 cores (`--p0` a `--p7`), a primeira que estiver livre. A bolinha aparece antes do nome na roda, na votação, na contagem, nos palpites, na melhor dica e no placar, pra achar a pessoa rápido. A cor nunca é a única informação: o nome está sempre escrito ao lado.

## Ícone e imagem do convite

O ícone do Migué: na mesa escura, um post-it amarelo "disfarçado" (óculos redondos, narigão rosa e bigode) olhando de lado, que é o que faz quem está dando migué. O rosa do nariz é a cor do impostor no jogo. A versão "maskable" (Android) deixa o post-it dentro do círculo central, então nada é cortado em ícone redondo.

`icons/share.png` (1200 × 630) é a imagem que aparece quando o link do jogo é mandado no WhatsApp e afins: o post-it disfarçado, o nome Migué e "o jogo do impostor", tudo no centro porque alguns apps cortam a prévia num quadrado. O endereço dela em `index.html` precisa ser completo (com `https://`), senão o WhatsApp não acha a imagem; quem publicar o jogo em outro endereço troca ali.

Pra gerar tudo de novo depois de mudar as cores: `python3 tools/migue-icons.py` e depois `python3 tools/android-icons.py`. **Depois de mudar um ícone, aumente o `?v=` nos endereços** em `manifest.webmanifest` e `index.html`. Desde o Chrome 144, o Android só troca o ícone de quem já instalou o app se o endereço do ícone mudar.

## Referências

- Material Design, tema escuro: https://m2.material.io/design/color/dark-theme.html
- WCAG 2.2 (contraste e tamanho de alvo): https://www.w3.org/TR/WCAG22/
- Apple Human Interface Guidelines, acessibilidade: https://developer.apple.com/design/human-interface-guidelines/accessibility
- Fan e colegas (2024), *Sensors*: comparação de fadiga visual entre cores de texto no modo escuro.
- Atkinson Hyperlegible, Braille Institute: https://www.brailleinstitute.org/freefont/
