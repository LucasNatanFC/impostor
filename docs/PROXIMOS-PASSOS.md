# Próximos passos

Melhorias que ficaram de fora por enquanto, com o motivo e o que seria preciso para fazer cada uma. Hoje o jogo é um site estático: não tem servidor próprio, banco de dados nem cadastro. O celular de quem cria a sala faz o papel de servidor durante a partida, e os celulares conversam por um broker MQTT público.

## Precisa de servidor próprio

### Ranking geral (entre noites e entre grupos)
O placar de hoje vale pela sala: as rodadas daquela noite, guardadas no celular de quem criou a sala por até 12 horas. Um ranking que junte várias noites, ou que compare grupos diferentes, precisa guardar os resultados num lugar central.

O que seria preciso:
- um servidor com banco de dados (Supabase e Firebase têm planos gratuitos que dariam conta no começo);
- um jeito de reconhecer a mesma pessoa em noites diferentes, o que leva ao item seguinte.

### Contas de jogador
Hoje cada pessoa entra só com um nome, e o nome muda de sala pra sala. Sem conta, o app não tem como saber que a "Ana" de hoje é a mesma de ontem.

O que seria preciso:
- login, de preferência com Google, que é o mais simples no Android;
- perfil com histórico de partidas, estatísticas e prêmios acumulados;
- regras de privacidade (LGPD), porque passaria a guardar dados pessoais.

### Broker de mensagens próprio
Os brokers públicos (EMQX, HiveMQ e Mosquitto) são gratuitos e compartilhados com todo mundo, sem garantia de que vão estar no ar nem de quanto aguentam. Pra uso entre amigos funciona bem. Pra um app publicado na Play Store, com muita gente jogando ao mesmo tempo, é arriscado.

O que seria preciso:
- um broker dedicado (EMQX Cloud e HiveMQ Cloud têm planos gratuitos pequenos e planos pagos);
- trocar a lista `BROKERS` em `src/services/net.js`, acrescentando o novo no fim da lista.

### Sala que não depende do celular do anfitrião
Se o celular de quem criou a sala descarregar ou fechar o navegador, a partida fica parada até ele voltar. Os outros veem o aviso "sem conexão". Com um servidor guardando o estado da sala, qualquer pessoa poderia assumir o lugar de anfitrião.

### Conferir sinônimos no palpite automaticamente
Hoje o app aceita sozinho só diferença de acento, maiúscula, espaço e plural. Já "busão" no lugar de "ônibus" precisa do "valeu" do anfitrião ou do juiz. Pra aceitar sinônimos sozinho, seria preciso consultar um dicionário de sinônimos ou uma IA num servidor, porque a lista toda não cabe no app.

## Precisa de conta na loja ou de decisão de negócio

### Publicar na Play Store
O app já é um PWA (tem manifest, service worker e ícones), então dá pra empacotar como app Android a partir do endereço publicado, com o [PWABuilder](https://www.pwabuilder.com/), no formato Trusted Web Activity.

O que seria preciso:
- conta de desenvolvedor no Google Play (é paga);
- política de privacidade publicada num endereço próprio;
- capturas de tela, descrição e classificação etária;
- de preferência, o broker próprio acima, antes de abrir pra muita gente.

### Ganhar dinheiro com propaganda
Anúncios em app de celular normalmente usam o AdMob, que exige app nativo ou um empacotamento que aceite o SDK dele. Também exige a política de privacidade e o consentimento de anúncios. Faz sentido decidir isso junto com a publicação na Play Store.

## Ideias que dá pra fazer depois, sem servidor

- **Medir a contribuição pelas dicas faladas.** As dicas são faladas em voz alta. O voto na "melhor dica" saiu em 13/12/2026 porque nem todo mundo votava e o placar ficava injusto. Dá pra testar dicas digitadas no app ou reconhecimento de voz, mas isso muda o jeito de jogar e o reconhecimento de voz em português varia muito de celular pra celular.
- **Cronômetro** pra rodada, pra votação e pro palpite do impostor.
- **Lista de palavras do grupo**: quem cria a sala escreve as próprias palavras (piadas internas, nomes de lugares da turma).
- **Jogar à distância**, cada um na sua casa: precisaria de dica digitada ou de uma chamada de voz junto.
- **Placar guardado no aparelho** por mais tempo (por exemplo, a semana toda), sem contas, só no celular de quem cria as salas.
