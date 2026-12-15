// Pares de palavras parecidas, pro modo "palavra parecida": a roda recebe uma palavra
// do par e o impostor recebe a outra (sem saber que é o impostor). O lado é sorteado.
//
// Fácil: parecidas, mas dá pra perceber a diferença nas dicas (carro e ônibus).
// Impossível: quase a mesma coisa (saudade e nostalgia).
// Para adicionar, inclua um par [palavra, parecida] no tema e no nível.

import { CATEGORIES, levelOf, shownCatId, extrasFor, chosenCats } from './words.js';

export const PAIRS = {
  comida: {
    facil: [
      ['Pizza', 'Hambúrguer'], ['Sorvete', 'Picolé'], ['Café', 'Chá'], ['Coxinha', 'Pastel'],
      ['Brigadeiro', 'Beijinho'], ['Banana', 'Maçã'], ['Suco de laranja', 'Limonada'],
      ['Pão francês', 'Torrada'], ['Batata frita', 'Mandioca frita'], ['Bolo de chocolate', 'Bolo de cenoura'],
      ['Leite', 'Iogurte'], ['Melancia', 'Melão'], ['Cachorro-quente', 'Misto-quente'], ['Pipoca', 'Amendoim'],
    ],
    medio: [
      ['Moqueca', 'Bobó de camarão'], ['Esfiha', 'Quibe'], ['Pamonha', 'Curau'], ['Canjica', 'Arroz-doce'],
      ['Quindim', 'Pudim'], ['Strogonoff', 'Escondidinho'], ['Tapioca', 'Cuscuz'], ['Picanha', 'Fraldinha'],
      ['Paçoca', 'Pé de moleque'], ['Chimarrão', 'Tereré'], ['Água de coco', 'Caldo de cana'], ['Nhoque', 'Ravióli'],
      ['Churros', 'Sonho'], ['Goiabada', 'Marmelada'], ['Jabuticaba', 'Uva'],
    ],
    dificil: [
      ['Vatapá', 'Caruru'], ['Tiramisu', 'Pavê'], ['Ceviche', 'Sashimi'], ['Guacamole', 'Vinagrete'],
      ['Paella', 'Risoto'], ['Carpaccio', 'Rosbife'], ['Shimeji', 'Shiitake'], ['Cupuaçu', 'Cacau'],
      ['Bolo de rolo', 'Rocambole'], ['Cocada', 'Quebra-queixo'], ['Sarapatel', 'Dobradinha'],
      ['Tutu de feijão', 'Feijão tropeiro'], ['Creme brûlée', 'Pudim de leite'], ['Tacacá', 'Pato no tucupi'],
      ['Fondue', 'Raclette'],
    ],
    impossivel: [
      ['Umami', 'Salgado'], ['Banho-maria', 'Fogo baixo'], ['Al dente', 'Ao ponto'], ['Fermentação', 'Maturação'],
      ['Caramelização', 'Gratinar'], ['Glúten', 'Lactose'], ['Escargot', 'Ostra'], ['Foie gras', 'Patê'],
      ['Trufa negra', 'Cogumelo'], ['Kombucha', 'Kefir'], ['Kimchi', 'Chucrute'], ['Tahine', 'Homus'],
      ['Marinada', 'Tempero'], ['Fermento natural', 'Fermento biológico'], ['Steak tartare', 'Quibe cru'],
    ],
  },
  lugares: {
    facil: [
      ['Praia', 'Piscina'], ['Escola', 'Faculdade'], ['Hospital', 'Posto de saúde'], ['Cinema', 'Teatro'],
      ['Supermercado', 'Padaria'], ['Restaurante', 'Lanchonete'], ['Parque', 'Praça'],
      ['Academia', 'Quadra de esportes'], ['Fazenda', 'Sítio'], ['Hotel', 'Pousada'], ['Estádio', 'Ginásio'],
      ['Banheiro', 'Vestiário'], ['Aeroporto', 'Rodoviária'], ['Zoológico', 'Aquário'],
    ],
    medio: [
      ['Biblioteca', 'Livraria'], ['Museu', 'Galeria de arte'], ['Delegacia', 'Fórum'],
      ['Posto de gasolina', 'Oficina mecânica'], ['Cemitério', 'Funerária'], ['Salão de beleza', 'Barbearia'],
      ['Navio de cruzeiro', 'Resort'], ['Circo', 'Parque de diversões'], ['Cachoeira', 'Rio'],
      ['Castelo', 'Palácio'], ['Deserto', 'Savana'], ['Pet shop', 'Clínica veterinária'],
      ['Floricultura', 'Jardim botânico'], ['Pronto-socorro', 'UTI'], ['Camarote', 'Arquibancada'],
      ['Cristo Redentor', 'Estátua da Liberdade'], ['Torre Eiffel', 'Big Ben'],
    ],
    dificil: [
      ['Planetário', 'Observatório'], ['Farol', 'Torre de vigia'], ['Vulcão', 'Gêiser'], ['Caverna', 'Mina'],
      ['Pântano', 'Manguezal'], ['Geleira', 'Iceberg'], ['Olaria', 'Serraria'], ['Mosteiro', 'Convento'],
      ['Brechó', 'Bazar'], ['Sebo', 'Antiquário'], ['Haras', 'Estábulo'], ['Usina hidrelétrica', 'Represa'],
      ['Ferro-velho', 'Lixão'], ['Machu Picchu', 'Chichén Itzá'], ['Pão de Açúcar', 'Corcovado'],
      ['Lençóis Maranhenses', 'Jalapão'], ['Pantanal', 'Amazônia'],
    ],
    impossivel: [
      ['Triângulo das Bermudas', 'Área 51'], ['Linha do Equador', 'Trópico de Capricórnio'],
      ['Atlântida', 'El Dorado'], ['Limbo', 'Purgatório'], ['Metaverso', 'Realidade virtual'],
      ['Catacumba', 'Cripta'], ['Duty free', 'Zona franca'], ['Embaixada', 'Consulado'],
      ['Bolsa de valores', 'Banco Central'], ['Torre de controle', 'Cabine do piloto'],
      ['Sala de espelhos', 'Labirinto'], ['Stonehenge', 'Ilha de Páscoa'], ['Sótão', 'Porão'],
      ['Cofre de banco', 'Caixa eletrônico'], ['Bunker', 'Abrigo antiaéreo'],
    ],
  },
  animais: {
    facil: [
      ['Cachorro', 'Gato'], ['Leão', 'Tigre'], ['Tubarão', 'Golfinho'], ['Cavalo', 'Zebra'], ['Galinha', 'Pato'],
      ['Vaca', 'Búfalo'], ['Coelho', 'Hamster'], ['Borboleta', 'Mariposa'], ['Macaco', 'Gorila'],
      ['Urso', 'Panda'], ['Porco', 'Javali'], ['Ovelha', 'Cabra'], ['Baleia', 'Orca'], ['Mosquito', 'Mosca'],
      ['Elefante', 'Rinoceronte'], ['Girafa', 'Camelo'],
    ],
    medio: [
      ['Jacaré', 'Crocodilo'], ['Capivara', 'Porquinho-da-índia'], ['Tucano', 'Papagaio'],
      ['Onça-pintada', 'Leopardo'], ['Coruja', 'Gavião'], ['Polvo', 'Lula'], ['Lobo', 'Raposa'],
      ['Canguru', 'Coala'], ['Bicho-preguiça', 'Tamanduá'], ['Flamingo', 'Garça'], ['Lagartixa', 'Calango'],
      ['Caranguejo', 'Siri'], ['Pavão', 'Peru'], ['Avestruz', 'Ema'], ['Joaninha', 'Vaga-lume'],
      ['Água-viva', 'Anêmona'],
    ],
    dificil: [
      ['Sapo', 'Rã'], ['Camelo', 'Dromedário'], ['Suricato', 'Mangusto'], ['Bicho-pau', 'Louva-a-deus'],
      ['Ouriço', 'Porco-espinho'], ['Castor', 'Lontra'], ['Foca', 'Leão-marinho'], ['Boto-cor-de-rosa', 'Golfinho'],
      ['Lagosta', 'Camarão'], ['Quati', 'Guaxinim'], ['Iguana', 'Camaleão'], ['Escorpião', 'Aranha'],
      ['Cigarra', 'Grilo'], ['Urubu', 'Abutre'], ['Jabuti', 'Tartaruga'], ['Hiena', 'Chacal'],
      ['Mula', 'Burro'], ['Leopardo', 'Guepardo'],
    ],
    impossivel: [
      ['Axolote', 'Salamandra'], ['Pangolim', 'Tatu'], ['Narval', 'Unicórnio'], ['Tardígrado', 'Ácaro'],
      ['Peixe-bolha', 'Baiacu'], ['Dodô', 'Mamute'], ['Ameba', 'Bactéria'], ['Plâncton', 'Krill'],
      ['Camuflagem', 'Mimetismo'], ['Hibernação', 'Migração'], ['Cadeia alimentar', 'Ecossistema'],
      ['Extinção', 'Evolução'], ['Ecolocalização', 'Sonar'], ['Fóssil', 'Esqueleto'],
      ['Teia de aranha', 'Casulo'], ['Colmeia', 'Formigueiro'],
    ],
  },
  objetos: {
    facil: [
      ['Celular', 'Tablet'], ['Garfo', 'Colher'], ['Copo', 'Xícara'], ['Cadeira', 'Banco'], ['Cama', 'Sofá'],
      ['Caneta', 'Lápis'], ['Tesoura', 'Faca'], ['Chinelo', 'Tênis'], ['Boné', 'Chapéu'],
      ['Óculos', 'Lente de contato'], ['Travesseiro', 'Almofada'], ['Toalha', 'Lençol'], ['Sabonete', 'Xampu'],
      ['Mochila', 'Bolsa'], ['Televisão', 'Computador'], ['Escova de dentes', 'Fio dental'],
    ],
    medio: [
      ['Garrafa térmica', 'Cantil'], ['Vela', 'Lanterna'], ['Carregador', 'Pilha'], ['Fone de ouvido', 'Caixa de som'],
      ['Panela de pressão', 'Frigideira'], ['Ventilador', 'Ar-condicionado'], ['Liquidificador', 'Batedeira'],
      ['Violão', 'Cavaquinho'], ['Câmera fotográfica', 'Filmadora'], ['Martelo', 'Marreta'], ['Vassoura', 'Rodo'],
      ['Secador de cabelo', 'Chapinha'], ['Microfone', 'Megafone'], ['Abajur', 'Luminária'], ['Mala', 'Baú'],
      ['Rede', 'Balanço'], ['Guarda-roupa', 'Cômoda'], ['Balde', 'Bacia'], ['Guarda-sol', 'Guarda-chuva'],
    ],
    dificil: [
      ['Grampeador', 'Furador de papel'], ['Fita adesiva', 'Cola'], ['Estetoscópio', 'Termômetro'],
      ['Bússola', 'Mapa'], ['Ampulheta', 'Cronômetro'], ['Lupa', 'Microscópio'], ['Binóculo', 'Luneta'],
      ['Abridor de latas', 'Espremedor de alho'], ['Ralador', 'Peneira'], ['Funil', 'Concha'],
      ['Cortador de unha', 'Lixa de unha'], ['Pinça', 'Alicate'], ['Chave de fenda', 'Chave inglesa'],
      ['Furadeira', 'Parafusadeira'], ['Fita métrica', 'Régua'], ['Cadeado', 'Corrente'], ['Dedal', 'Agulha'],
      ['Ioiô', 'Pião'],
    ],
    impossivel: [
      ['Metrônomo', 'Diapasão'], ['Ábaco', 'Calculadora'], ['Gramofone', 'Vitrola'], ['Disquete', 'Pen drive'],
      ['Fita cassete', 'Fita VHS'], ['Máquina de escrever', 'Teclado'], ['Mimeógrafo', 'Xerox'],
      ['Lamparina', 'Lampião'], ['Mata-borrão', 'Corretivo'], ['Periscópio', 'Telescópio'], ['Prisma', 'Lente'],
      ['Ímã', 'Para-raios'], ['Bumerangue', 'Frisbee'], ['Cata-vento', 'Moinho'], ['Filtro dos sonhos', 'Mandala'],
      ['Sino', 'Campainha'], ['Pedra de amolar', 'Lixa'],
    ],
  },
  profissoes: {
    facil: [
      ['Médico', 'Enfermeiro'], ['Bombeiro', 'Policial'], ['Cozinheiro', 'Garçom'],
      ['Piloto de avião', 'Comissário de bordo'], ['Cantor', 'Dançarino'], ['Ator', 'Diretor de cinema'],
      ['Motorista de ônibus', 'Taxista'], ['Padeiro', 'Confeiteiro'], ['Cabeleireiro', 'Barbeiro'],
      ['Carteiro', 'Entregador'], ['Palhaço', 'Mágico'], ['Pescador', 'Marinheiro'],
      ['Pintor', 'Desenhista'], ['Agricultor', 'Jardineiro'], ['Jogador de futebol', 'Técnico de futebol'],
    ],
    medio: [
      ['Advogado', 'Juiz'], ['Mecânico', 'Eletricista'], ['Fotógrafo', 'Cinegrafista'],
      ['Jornalista', 'Apresentador de TV'], ['Programador', 'Designer'], ['Engenheiro', 'Arquiteto'],
      ['Detetive', 'Espião'], ['Personal trainer', 'Professor de educação física'], ['Psicólogo', 'Psiquiatra'],
      ['DJ', 'Músico'], ['Manicure', 'Maquiador'], ['Segurança', 'Porteiro'], ['Costureira', 'Estilista'],
      ['Encanador', 'Chaveiro'], ['Guia turístico', 'Agente de viagens'], ['Recepcionista', 'Secretária'],
      ['Tatuador', 'Grafiteiro'], ['Influenciador digital', 'Youtuber'],
    ],
    dificil: [
      ['Contador', 'Economista'], ['Farmacêutico', 'Químico'], ['Nutricionista', 'Nutrólogo'],
      ['Fonoaudiólogo', 'Otorrino'], ['Arqueólogo', 'Paleontólogo'], ['Astrônomo', 'Astrólogo'],
      ['Biólogo marinho', 'Oceanógrafo'], ['Tradutor', 'Intérprete'], ['Locutor', 'Narrador esportivo'],
      ['Roteirista', 'Escritor'], ['Cenógrafo', 'Figurinista'], ['Chef de cozinha', 'Cozinheiro'],
      ['Açougueiro', 'Peixeiro'], ['Sapateiro', 'Alfaiate'], ['Marceneiro', 'Carpinteiro'],
      ['Vidraceiro', 'Serralheiro'], ['Leiloeiro', 'Corretor de imóveis'], ['Mergulhador', 'Salva-vidas'],
    ],
    impossivel: [
      ['Ourives', 'Joalheiro'], ['Cartógrafo', 'Geógrafo'], ['Taxidermista', 'Embalsamador'],
      ['Apicultor', 'Pecuarista'], ['Luthier', 'Afinador de piano'], ['Ceramista', 'Escultor'],
      ['Ferreiro', 'Soldador'], ['Relojoeiro', 'Técnico de celular'],
      ['Restaurador de obras de arte', 'Curador de museu'], ['Ventríloquo', 'Marionetista'], ['Dublê', 'Acrobata'],
      ['Paparazzo', 'Repórter fotográfico'], ['Tabelião', 'Escrivão'], ['Cerimonialista', 'Organizador de eventos'],
      ['Calígrafo', 'Tipógrafo'], ['Perfumista', 'Químico'], ['Perito criminal', 'Legista'],
      ['Astrólogo', 'Tarólogo'],
    ],
  },
  lazer: {
    facil: [
      ['Futebol', 'Futsal'], ['Vôlei', 'Basquete'], ['Natação', 'Mergulho'], ['Skate', 'Patins'],
      ['Corrida', 'Caminhada'], ['Boxe', 'Luta livre'], ['Xadrez', 'Damas'], ['Videogame', 'Jogo de tabuleiro'],
      ['Esconde-esconde', 'Pega-pega'], ['Amarelinha', 'Pular corda'], ['Quebra-cabeça', 'Palavras cruzadas'],
      ['Tênis', 'Pingue-pongue'], ['Boliche', 'Sinuca'], ['Pescaria', 'Camping'], ['Dominó', 'Baralho'],
      ['Piquenique', 'Churrasco'],
    ],
    medio: [
      ['Surfe', 'Bodyboard'], ['Judô', 'Jiu-jítsu'], ['Capoeira', 'Caratê'], ['Escalada', 'Rapel'],
      ['Paraquedismo', 'Asa-delta'], ['Golfe', 'Minigolfe'], ['Futevôlei', 'Vôlei de praia'], ['Patinação', 'Esqui'],
      ['Truco', 'Pôquer'], ['Trilha', 'Montanhismo'], ['Balé', 'Dança contemporânea'], ['Crochê', 'Tricô'],
      ['Jardinagem', 'Horta'], ['Maratona', 'Triatlo'], ['Hipismo', 'Rodeio'], ['Stand-up paddle', 'Caiaque'],
      ['Tirolesa', 'Bungee jump'], ['Bingo', 'Loteria'], ['Cabo de guerra', 'Braço de ferro'],
    ],
    dificil: [
      ['Esgrima', 'Arco e flecha'], ['Polo aquático', 'Handebol'], ['Nado sincronizado', 'Saltos ornamentais'],
      ['Remo', 'Canoagem'], ['Salto com vara', 'Salto em altura'], ['Arremesso de peso', 'Lançamento de dardo'],
      ['Ginástica rítmica', 'Ginástica artística'], ['Badminton', 'Peteca'], ['Beisebol', 'Críquete'],
      ['Rúgbi', 'Futebol americano'], ['Hóquei no gelo', 'Patinação artística'], ['Bilboquê', 'Pião'],
      ['Origami', 'Tangram'], ['Slackline', 'Corda bamba'], ['Kitesurfe', 'Windsurfe'], ['Sudoku', 'Caça-palavras'],
      ['Gamão', 'Damas'], ['Sinuca', 'Bilhar'],
    ],
    impossivel: [
      ['Curling', 'Bocha'], ['Biatlo', 'Esqui cross-country'], ['Pentatlo moderno', 'Decatlo'],
      ['Lacrosse', 'Hóquei na grama'], ['Squash', 'Frescobol'], ['Skeleton', 'Luge'],
      ['Corrida de orientação', 'Caça ao tesouro'], ['Mahjong', 'Go'], ['Cinco Marias', 'Bolinha de gude'],
      ['Bafo', 'Figurinha'], ['Taco', 'Críquete'], ['Pique-bandeira', 'Queimada'], ['Adedonha', 'Forca'],
      ['Telefone sem fio', 'Mímica'], ['Batalha naval', 'Jogo da velha'], ['Levantamento de peso', 'Crossfit'],
      ['Xadrez às cegas', 'Xadrez relâmpago'],
    ],
  },
  festa: {
    facil: [
      ['Aniversário', 'Festa surpresa'], ['Réveillon', 'Natal'], ['Páscoa', 'Dia das Crianças'], ['Show', 'Festival'],
      ['Balão', 'Confete'], ['Bolo de aniversário', 'Torta'], ['Fantasia', 'Máscara'], ['Fogos de artifício', 'Rojão'],
      ['Churrasco', 'Feijoada'], ['Halloween', 'Carnaval'], ['Presente', 'Lembrancinha'],
      ['Docinhos', 'Salgadinhos'], ['Pista de dança', 'Palco'], ['Formatura', 'Colação de grau'],
      ['Convite', 'Ingresso'],
    ],
    medio: [
      ['Balada', 'Boate'], ['Chá de bebê', 'Chá de panela'], ['Luau', 'Fogueira'], ['Bloco de rua', 'Trio elétrico'],
      ['Confete', 'Serpentina'], ['Selfie', 'Foto em grupo'], ['Brinde', 'Discurso'], ['Pagode', 'Samba'],
      ['Sertanejo', 'Forró'], ['Funk', 'Rap'], ['Micareta', 'Rave'], ['Despedida de solteiro', 'Lua de mel'],
      ['Batizado', 'Primeira comunhão'], ['Quadrilha', 'Dança de salão'], ['Buquê', 'Grinalda'],
    ],
    dificil: [
      ['Correio elegante', 'Bilhetinho'], ['Pau de sebo', 'Corrida de saco'], ['Bem-casado', 'Pão de mel'],
      ['Lembrancinha', 'Sacolinha surpresa'], ['Mestre de cerimônias', 'Animador de festa'],
      ['Chuva de arroz', 'Chuva de pétalas'], ['Valsa de 15 anos', 'Valsa dos noivos'], ['Debutante', 'Noiva'],
      ['Pulseirinha VIP', 'Credencial'], ['Penetra', 'Convidado'],
      ['Baile de máscaras', 'Baile à fantasia'], ['Arraiá', 'Quermesse'], ['Língua de sogra', 'Apito'],
      ['Chapéu de aniversário', 'Coroa'], ['Mestre-sala', 'Porta-bandeira'], ['Dama de honra', 'Daminha'],
      ['Padrinho de casamento', 'Testemunha'],
    ],
    impossivel: [
      ['Bodas de ouro', 'Bodas de prata'], ['Pular sete ondas', 'Lentilha de Ano-Novo'], ['Simpatia', 'Promessa'],
      ['Folia de Reis', 'Pastoril'], ['Bumba meu boi', 'Festival de Parintins'], ['Círio de Nazaré', 'Romaria'],
      ['Cavalhada', 'Rodeio'], ['Congada', 'Maracatu'], ['Dia dos Mortos', 'Finados'],
      ['Hanukkah', 'Diwali'], ['Ano-Novo chinês', 'Festival das Lanternas'], ['Mardi Gras', 'Carnaval de Veneza'],
      ['Festa do Divino', 'Festa de Iemanjá'], ['Lavagem do Bonfim', 'Procissão'], ['Bate-volta', 'Excursão'],
    ],
  },
  festa18: {
    facil: [
      ['Cerveja', 'Chope'], ['Vinho', 'Champanhe'], ['Caipirinha', 'Caipiroska'], ['Vodka', 'Tequila'],
      ['Whisky', 'Cachaça'], ['Bar', 'Boteco'], ['Happy hour', 'Open bar'], ['Ressaca', 'Dor de cabeça'],
      ['Saideira', 'Esquenta'], ['Barman', 'Garçom'], ['Petisco', 'Porção'], ['Drink', 'Coquetel'],
      ['Balde de gelo', 'Cooler'],
    ],
    medio: [
      ['Quentão', 'Vinho quente'], ['Espumante', 'Sidra'], ['Gin tônica', 'Moscow mule'], ['Mojito', 'Caipirinha'],
      ['Margarita', 'Piña colada'], ['Sangria', 'Clericot'], ['Batida de coco', 'Licor'], ['Rum', 'Cachaça'],
      ['Saquê', 'Soju'], ['Pinga', 'Aguardente'], ['Shot', 'Dose dupla'], ['Adega', 'Cervejaria'],
      ['Pub', 'Boteco'], ['Rodada', 'Saideira'],
    ],
    dificil: [
      ['Rabo de galo', 'Negroni'], ['Aperol spritz', 'Campari'], ['Caipisaquê', 'Caipiroska'],
      ['Chope de vinho', 'Sangria'], ['Cerveja artesanal', 'Chope'], ['IPA', 'Pilsen'], ['Sommelier', 'Barman'],
      ['Saca-rolhas', 'Abridor de garrafa'], ['Decanter', 'Jarra'], ['Coqueteleira', 'Liquidificador'],
      ['Pé-sujo', 'Boteco'], ['Torneira de chope', 'Barril'], ['Degustação', 'Harmonização'],
      ['Taça de vinho', 'Taça de champanhe'],
    ],
    impossivel: [
      ['Terroir', 'Safra'], ['Malte', 'Lúpulo'], ['Fermentação', 'Destilação'], ['Destilaria', 'Alambique'],
      ['Taninos', 'Acidez'], ['Brut', 'Demi-sec'], ['Vermute', 'Bitter'], ['Grappa', 'Mezcal'],
      ['Steinhäger', 'Conhaque'], ['Vinho do Porto', 'Vinho Madeira'], ['Oktoberfest', 'Festa da Uva'],
      ['Lei seca', 'Bafômetro'], ['Single malt', 'Blend'], ['Rótulo', 'Rolha'],
    ],
  },
  transporte: {
    facil: [
      ['Carro', 'Ônibus'], ['Avião', 'Helicóptero'], ['Bicicleta', 'Moto'], ['Metrô', 'Trem'], ['Navio', 'Barco'],
      ['Caminhão', 'Van'], ['Táxi', 'Carro de aplicativo'], ['Ambulância', 'Viatura de polícia'],
      ['Patinete', 'Skate'], ['Foguete', 'Disco voador'], ['Trator', 'Colheitadeira'], ['Lancha', 'Jet ski'],
      ['Carrinho de bebê', 'Carrinho de supermercado'], ['Escada rolante', 'Elevador'],
      ['Carro de bombeiro', 'Caminhão-pipa'],
    ],
    medio: [
      ['Submarino', 'Porta-aviões'], ['Balão de ar quente', 'Dirigível'], ['Jet ski', 'Banana boat'],
      ['Canoa', 'Caiaque'], ['Teleférico', 'Tirolesa'], ['Carroça', 'Charrete'], ['Kart', 'Carro de corrida'],
      ['Limusine', 'Carro conversível'], ['Bonde', 'VLT'], ['Trenó', 'Snowboard'], ['Jangada', 'Balsa'],
      ['Ultraleve', 'Planador'], ['Mototáxi', 'Motoboy'], ['Iate', 'Veleiro'], ['Guincho', 'Caminhão cegonha'],
      ['Betoneira', 'Caminhão de lixo'], ['Empilhadeira', 'Guindaste'], ['Triciclo', 'Velotrol'],
    ],
    dificil: [
      ['Dirigível', 'Balão meteorológico'], ['Planador', 'Asa-delta'], ['Riquixá', 'Tuk-tuk'], ['Gôndola', 'Barca'],
      ['Locomotiva a vapor', 'Trem-bala'], ['Caravela', 'Navio pirata'], ['Catamarã', 'Escuna'],
      ['Rebocador', 'Balsa'], ['Porta-aviões', 'Navio de guerra'], ['Quadriciclo', 'Buggy'],
      ['Segway', 'Hoverboard'], ['Parapente', 'Paraquedas'], ['Carro alegórico', 'Trio elétrico'],
      ['Drone', 'Aeromodelo'], ['Ônibus espacial', 'Sonda espacial'], ['Esteira rolante', 'Esteira de bagagem'],
      ['Bote salva-vidas', 'Boia'],
    ],
    impossivel: [
      ['Teletransporte', 'Máquina do tempo'], ['Tapete voador', 'Vassoura de bruxa'], ['Carro voador', 'Jetpack'],
      ['Hyperloop', 'Tubo pneumático'], ['Elevador espacial', 'Estação espacial'], ['Perna de pau', 'Pogobol'],
      ['Carrinho de rolimã', 'Carrinho de mão'], ['Liteira', 'Carruagem'], ['Navio fantasma', 'Arca de Noé'],
      ['Carona', 'Lotação'], ['Engarrafamento', 'Rodízio de placas'], ['Pedágio', 'Radar de velocidade'],
      ['Boia', 'Colete salva-vidas'], ['Faixa de pedestre', 'Semáforo'], ['Baldeação', 'Conexão de voo'],
    ],
  },
  ideias: {
    facil: [
      ['Amor', 'Paixão'], ['Medo', 'Susto'], ['Alegria', 'Felicidade'], ['Tristeza', 'Choro'], ['Raiva', 'Ódio'],
      ['Sono', 'Cansaço'], ['Fome', 'Sede'], ['Frio', 'Calor'], ['Sorte', 'Azar'], ['Sonho', 'Pesadelo'],
      ['Amizade', 'Namoro'], ['Dor', 'Coceira'], ['Cócegas', 'Arrepio'], ['Risada', 'Sorriso'],
      ['Preguiça', 'Tédio'], ['Beijo', 'Abraço'], ['Pressa', 'Atraso'],
    ],
    medio: [
      ['Ciúme', 'Inveja'], ['Vergonha', 'Timidez'], ['Orgulho', 'Vaidade'], ['Paciência', 'Calma'],
      ['Coragem', 'Ousadia'], ['Esperança', 'Fé'], ['Nervosismo', 'Ansiedade'], ['Confiança', 'Segurança'],
      ['Gratidão', 'Generosidade'], ['Liberdade', 'Independência'], ['Silêncio', 'Paz'], ['Mentira', 'Segredo'],
      ['Promessa', 'Juramento'], ['Fofoca', 'Boato'], ['Arrependimento', 'Culpa'], ['Teimosia', 'Birra'],
      ['Desculpa', 'Perdão'], ['Fama', 'Sucesso'],
    ],
    dificil: [
      ['Saudade', 'Nostalgia'], ['Ironia', 'Sarcasmo'], ['Empatia', 'Compaixão'], ['Rancor', 'Mágoa'],
      ['Desconfiança', 'Dúvida'], ['Ambição', 'Ganância'], ['Humildade', 'Modéstia'], ['Tolerância', 'Respeito'],
      ['Justiça', 'Vingança'], ['Destino', 'Acaso'], ['Intuição', 'Pressentimento'], ['Inspiração', 'Criatividade'],
      ['Memória', 'Lembrança'], ['Imaginação', 'Fantasia'], ['Rotina', 'Hábito'], ['Tradição', 'Costume'],
      ['Ego', 'Autoestima'], ['Sabedoria', 'Inteligência'],
    ],
    impossivel: [
      ['Déjà vu', 'Coincidência'], ['Procrastinação', 'Preguiça'], ['Efeito borboleta', 'Efeito dominó'],
      ['Paradoxo', 'Contradição'], ['Livre-arbítrio', 'Destino'], ['Serendipidade', 'Sorte'], ['Entropia', 'Caos'],
      ['Placebo', 'Superstição'], ['Síndrome do impostor', 'Insegurança'], ['Vergonha alheia', 'Constrangimento'],
      ['Zona de conforto', 'Estagnação'], ['Burocracia', 'Papelada'], ['Carma', 'Merecimento'],
      ['Ressaca moral', 'Arrependimento'], ['Epifania', 'Insight'], ['Utopia', 'Distopia'], ['Dilema', 'Escolha'],
      ['Infinito', 'Eternidade'], ['Telepatia', 'Intuição'], ['Fuso horário', 'Horário de verão'],
    ],
  },
  escola: {
    facil: [
      ['Prova', 'Trabalho'], ['Lousa', 'Quadro branco'], ['Giz', 'Canetão'], ['Recreio', 'Intervalo'],
      ['Merenda', 'Lanche'], ['Uniforme', 'Farda'], ['Boletim', 'Caderneta'],
      ['Fila do lanche', 'Fila da cantina'], ['Aula de educação física', 'Aula de artes'],
      ['Lição de casa', 'Trabalho em grupo'], ['Chamada', 'Lista de presença'],
      ['Sala de aula', 'Biblioteca'], ['Estojo', 'Lancheira'],
    ],
    medio: [
      ['Vestibular', 'Concurso'], ['Calouro', 'Veterano'], ['Trote', 'Semana de recepção'],
      ['Apostila', 'Livro didático'], ['Recuperação', 'Prova final'], ['Feira de ciências', 'Gincana'],
      ['Matrícula', 'Rematrícula'], ['Coordenador', 'Diretor'], ['Inspetor', 'Porteiro'],
      ['Simulado', 'Prova'], ['Redação', 'Resumo'], ['Seminário', 'Palestra'], ['Bandejão', 'Cantina'],
      ['Grêmio estudantil', 'Centro acadêmico'], ['Monitoria', 'Aula de reforço'],
    ],
    dificil: [
      ['TCC', 'Monografia'], ['Orientador', 'Coorientador'], ['Banca', 'Júri'], ['Diploma', 'Certificado'],
      ['Ementa', 'Programa da disciplina'], ['Estágio', 'Primeiro emprego'], ['Mestrado', 'Doutorado'],
      ['Reitoria', 'Secretaria'], ['Campus', 'Cidade universitária'], ['Atlética', 'Bateria universitária'],
      ['Jubilar', 'Trancar matrícula'], ['Plágio', 'Cópia'], ['Bibliografia', 'Referência'],
      ['Conselho de classe', 'Reunião de pais'], ['Iniciação científica', 'Monitoria'],
    ],
    impossivel: [
      ['Decoreba', 'Memória fotográfica'], ['Estudar na véspera', 'Virar a noite'],
      ['Branco na prova', 'Nervoso de prova'], ['Vocação', 'Talento'], ['Didática', 'Oratória'],
      ['Pedagogia', 'Psicologia'], ['Aprendizado', 'Conhecimento'], ['Sede de saber', 'Curiosidade'],
      ['Ano letivo', 'Semestre'], ['Tese', 'Dissertação'], ['Ponto extra', 'Nota de corte'],
      ['Segunda chamada', 'Prova substitutiva'], ['Método de estudo', 'Cronograma de estudos'],
    ],
  },
  filmes: {
    facil: [
      ['Vilão', 'Mocinho'], ['Super-herói', 'Herói mascarado'], ['Comédia', 'Drama'], ['Filme de terror', 'Suspense'],
      ['Desenho animado', 'Animação'], ['Vampiro', 'Lobisomem'], ['Fantasma', 'Assombração'],
      ['Bruxa', 'Feiticeira'], ['Pirata', 'Marinheiro'], ['Espião', 'Detetive'],
      ['Alienígena', 'Astronauta'], ['Trailer', 'Propaganda'], ['Final feliz', 'Final triste'],
      ['Princesa', 'Rainha'],
    ],
    medio: [
      ['Temporada', 'Episódio'], ['Legenda', 'Dublagem'], ['Figurante', 'Dublê'],
      ['Roteiro', 'Sinopse'], ['Continuação', 'Remake'], ['Estreia', 'Pré-estreia'],
      ['Bilheteria', 'Audiência'], ['Novela', 'Série'], ['Documentário', 'Reportagem'], ['Musical', 'Show'],
      ['Elenco', 'Equipe'], ['Flashback', 'Sonho'], ['Tapete vermelho', 'Premiação'],
      ['Bastidores', 'Camarim'],
    ],
    dificil: [
      ['Plano-sequência', 'Corte seco'], ['Câmera lenta', 'Câmera acelerada'],
      ['Trilha sonora', 'Música tema'], ['Efeitos especiais', 'Computação gráfica'],
      ['Tela verde', 'Cenário'], ['Storyboard', 'Roteiro'], ['Making of', 'Erro de gravação'],
      ['Figurinista', 'Maquiador'], ['Roteiro adaptado', 'Roteiro original'], ['Spin-off', 'Prequela'],
      ['Sitcom', 'Novela'], ['Faroeste', 'Filme de guerra'], ['Ficção científica', 'Fantasia'],
      ['Voz original', 'Narrador'],
    ],
    impossivel: [
      ['Quarta parede', 'Bastidores'], ['Clichê', 'Lugar-comum'], ['Anti-herói', 'Vilão'],
      ['Final aberto', 'Gancho de temporada'], ['Furo de roteiro', 'Erro de continuidade'],
      ['Catarse', 'Emoção'], ['Melodrama', 'Tragédia'], ['Narrativa', 'Trama'],
      ['Metalinguagem', 'Referência'], ['Verossimilhança', 'Realismo'], ['Canastrão', 'Exagerado'],
      ['Universo expandido', 'Franquia'], ['Arco do personagem', 'Jornada do herói'],
    ],
  },
  internet: {
    facil: [
      ['Meme', 'Figurinha'], ['Print', 'Foto'], ['Live', 'Vídeo gravado'], ['Story', 'Post'],
      ['Curtida', 'Comentário'], ['Seguidor', 'Amigo'], ['Áudio', 'Mensagem de texto'], ['Emoji', 'Carinha'],
      ['Senha', 'Código'], ['Download', 'Upload'], ['Notificação', 'Alarme'],
      ['Chamada de vídeo', 'Ligação'], ['Grupo da família', 'Grupo da escola'],
      ['Modo avião', 'Modo silencioso'],
    ],
    medio: [
      ['Trend', 'Desafio viral'], ['Hashtag', 'Arroba'], ['Comentário fixado', 'Resposta'],
      ['Podcast', 'Programa de rádio'], ['Streaming', 'TV a cabo'], ['Nuvem', 'Pen drive'],
      ['Bloquear', 'Silenciar'], ['Visualizado', 'Não lido'], ['Textão', 'Desabafo'], ['Spam', 'Corrente'],
      ['Perfil fake', 'Golpista'], ['Notícia falsa', 'Boato'], ['Pop-up', 'Propaganda'],
      ['Tutorial', 'Manual'], ['Modo escuro', 'Modo noturno'],
    ],
    dificil: [
      ['Engajamento', 'Alcance'], ['Cancelamento', 'Polêmica'], ['Hater', 'Troll'],
      ['Caça-clique', 'Manchete'], ['Lag', 'Travamento'], ['Servidor', 'Banco de dados'],
      ['Backup', 'Cópia de segurança'], ['Criptografia', 'Senha'], ['Aba anônima', 'Histórico'],
      ['Navegador', 'Buscador'], ['Moderador', 'Administrador'], ['Bot', 'Robô'], ['Banimento', 'Suspensão'],
      ['Avatar', 'Foto de perfil'],
    ],
    impossivel: [
      ['Hype', 'Expectativa'], ['Climão no grupo', 'Constrangimento'],
      ['Medo de ficar de fora', 'Ansiedade'], ['Pegada digital', 'Rastro'], ['Privacidade', 'Anonimato'],
      ['Desinformação', 'Mentira'], ['Tempo de tela', 'Vício em celular'], ['Detox digital', 'Férias'],
      ['Nativo digital', 'Geração'], ['Identidade digital', 'Perfil'],
      ['Bolha de filtro', 'Câmara de eco'], ['Zoeira', 'Trollagem'], ['Indireta', 'Recado'],
    ],
  },
  brasil: {
    facil: [
      ['Saci', 'Curupira'], ['Iara', 'Sereia'], ['Boitatá', 'Mula sem cabeça'], ['Cuca', 'Bicho-papão'],
      ['Amazônia', 'Pampa'], ['Cerrado', 'Caatinga'], ['Mata Atlântica', 'Floresta'],
      ['Bandeira do Brasil', 'Hino nacional'], ['Rio São Francisco', 'Rio Amazonas'],
      ['Banho de rio', 'Banho de cachoeira'], ['Sertão', 'Interior'], ['Lenda urbana', 'Mito'],
      ['Fita do Bonfim', 'Pulseira'],
    ],
    medio: [
      ['Frevo', 'Maracatu'], ['Axé', 'Pagode'], ['Bossa nova', 'MPB'], ['Pororoca', 'Onda gigante'],
      ['Vitória-régia', 'Ipê-amarelo'], ['Literatura de cordel', 'Repente'], ['Xilogravura', 'Gravura'],
      ['Carranca', 'Máscara'], ['Cangaceiro', 'Vaqueiro'], ['Gaúcho', 'Peão'], ['Mandacaru', 'Cacto'],
      ['Pau-brasil', 'Seringueira'], ['Renda de bilro', 'Crochê'], ['Quilombo', 'Aldeia'],
    ],
    dificil: [
      ['Maculelê', 'Capoeira'], ['Jongo', 'Ciranda'], ['Carimbó', 'Lundu'], ['Catira', 'Fandango'],
      ['Caboclo de lança', 'Maracatu rural'], ['Tambor de crioula', 'Coco de roda'], ['Figa', 'Amuleto'],
      ['Muiraquitã', 'Cerâmica marajoara'], ['Jalapão', 'Deserto'], ['Chapada Diamantina', 'Serra'],
      ['Cataratas do Iguaçu', 'Cachoeira'], ['Encontro das Águas', 'Pororoca'], ['Marujada', 'Congada'],
      ['Caiçara', 'Ribeirinho'],
    ],
    impossivel: [
      ['Jeitinho brasileiro', 'Malandragem'], ['Gambiarra', 'Improviso'], ['Cafuné', 'Carinho'],
      ['Xodó', 'Paixão'], ['Arretado', 'Bravo'], ['Oxente', 'Uai'], ['Bairrismo', 'Orgulho'],
      ['Sincretismo', 'Mistura'], ['Antropofagia', 'Tropicália'], ['Ginga', 'Rebolado'],
      ['Complexo de vira-lata', 'Autoestima'], ['Calor humano', 'Simpatia'], ['Brasilidade', 'Identidade'],
    ],
  },
};

// Lista de { pair: [a, b], cat } pros temas e nível ("tudo" junta todos os temas; `sel` como no poolFor).
// `allowed` (lista de ids): no "Todos os temas", só sorteia desses (temas liberados no modo grátis).
// Pares +18 só entram dentro do tema deles (Festa), escolhido sozinho, quando estão em `allowed`, como no poolFor.
export function pairsFor(sel, level, allowed = null) {
  const lv = levelOf(level);
  const open = (c) => (allowed ? allowed.includes(c.id) : !c.adult);
  // "Tudo" nunca sorteia par +18.
  const all = CATEGORIES.filter((c) => open(c) && !c.adult).map((c) => c.id);
  const safe = CATEGORIES.filter((c) => !c.adult).map((c) => c.id);
  const picked = (chosenCats(sel) || []).filter((id) => PAIRS[id]);
  const extras = picked.length === 1 ? extrasFor(picked[0], allowed).map((c) => c.id) : [];
  const cats = picked.length ? [...picked, ...extras] : all.length ? all : safe;
  const out = [];
  for (const cat of cats) for (const pair of PAIRS[cat]?.[lv] || []) out.push({ pair, cat: shownCatId(cat) });
  return out;
}

export const pairKey = (pair) => pair.join('|');
