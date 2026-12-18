// Palavras do jogo em inglês. RASCUNHO: escrito para quem fala inglês (não é tradução da lista
// em português) e ainda precisa da revisão de alguém que conheça bem o jogo e o idioma.
// Mesmos ids de tema e de nível da lista em português; tests/i18n.mjs confere.
//
// Easy: everyday things.  Medium: well known, less obvious.
// Hard: specific, less common.  Impossible: abstract ideas and rare things.

export const ALL_LABEL = 'Everything';

export const LEVELS = [
  { id: 'facil', label: 'Easy', note: 'Everyday things everybody knows.' },
  { id: 'medio', label: 'Medium', note: 'Well-known words, but less obvious.' },
  { id: 'dificil', label: 'Hard', note: 'Specific things that are less common.' },
  { id: 'impossivel', label: 'Impossible', note: 'Abstract ideas and rare things. Good luck.' },
];

export const CATEGORIES = [
  {
    id: 'comida',
    label: 'Food',
    words: {
      facil: [
        'Pizza', 'Hamburger', 'Hot dog', 'French fries', 'Ice cream', 'Chocolate', 'Popcorn', 'Pancakes',
        'Spaghetti', 'Sandwich', 'Salad', 'Soup', 'Apple', 'Banana', 'Strawberry', 'Watermelon', 'Orange juice',
        'Milk', 'Cheese', 'Bread', 'Cookie', 'Cake', 'Donut', 'Eggs', 'Bacon', 'Cereal', 'Peanut butter',
        'Toast', 'Fried chicken', 'Coffee', 'Grapes', 'Lemonade', 'Muffin', 'Sushi', 'Taco',
      ],
      medio: [
        'Burrito', 'Lasagna', 'Mac and cheese', 'Meatballs', 'Waffles', 'Bagel', 'Pretzel', 'Brownie',
        'Cheesecake', 'Apple pie', 'Milkshake', 'Smoothie', 'Nachos', 'Guacamole', 'Fish and chips',
        'Corn on the cob', 'Clam chowder', 'Barbecue ribs', 'Corn dog', 'Cupcake', 'Croissant', 'Pot roast',
        'Grilled cheese', 'Chicken nuggets', 'Coleslaw', 'Mashed potatoes', 'Pickles', 'Avocado toast',
        'Ramen', 'Dumplings', 'Hummus', 'Cotton candy', 'Granola',
      ],
      dificil: [
        'Tiramisu', 'Fondue', 'Ceviche', 'Paella', 'Ratatouille', 'Carpaccio', 'Risotto', 'Quiche',
        'Creme brulee', 'Beef Wellington', 'Shepherd\'s pie', 'Gumbo', 'Jambalaya', 'Pad thai', 'Pho',
        'Kimchi', 'Falafel', 'Baklava', 'Gnocchi', 'Brisket', 'Biscuits and gravy', 'Eggs Benedict',
        'Key lime pie', 'Scone', 'Clotted cream', 'Haggis', 'Poutine', 'Bao bun',
      ],
      impossivel: [
        'Umami', 'Al dente', 'Fermentation', 'Gluten', 'Caramelization', 'Sourdough starter', 'Truffle',
        'Foie gras', 'Escargot', 'Kombucha', 'Tahini', 'Marinade', 'Steak tartare', 'Molecular gastronomy',
        'Brunch', 'Comfort food', 'Food coma', 'Leftovers', 'Sugar rush', 'Five-second rule', 'Acquired taste',
        'Secret recipe',
      ],
    },
  },
  {
    id: 'lugares',
    label: 'Places',
    words: {
      facil: [
        'Beach', 'School', 'Hospital', 'Movie theater', 'Supermarket', 'Park', 'Restaurant', 'Library',
        'Airport', 'Zoo', 'Bakery', 'Church', 'Gym', 'Swimming pool', 'Bank', 'Post office', 'Pharmacy',
        'Mall', 'Farm', 'Playground', 'Kitchen', 'Bathroom', 'Bedroom', 'Garden', 'Office', 'Hotel', 'Museum',
      ],
      medio: [
        'Amusement park', 'Aquarium', 'Bowling alley', 'Train station', 'Gas station', 'Laundromat',
        'Campsite', 'Stadium', 'Concert hall', 'Fire station', 'Police station', 'Courthouse', 'Barbershop',
        'Hair salon', 'Car wash', 'Parking lot', 'Drive-in', 'Diner', 'Food court', 'Skate park', 'Ski resort',
        'Lighthouse', 'Castle', 'Island', 'Desert', 'Jungle', 'Waterfall', 'Volcano', 'Cave', 'Harbor',
      ],
      dificil: [
        'Observatory', 'Planetarium', 'Greenhouse', 'Vineyard', 'Monastery', 'Embassy', 'Prison',
        'Casino', 'Cemetery', 'Junkyard', 'Pawn shop', 'Flea market', 'Botanical garden', 'Theme hotel',
        'Wax museum', 'Escape room', 'Recording studio', 'Newsroom', 'Control tower', 'Submarine base',
        'Oil rig', 'Ghost town', 'Bunker', 'Attic', 'Basement', 'Treehouse', 'Igloo', 'Space station',
        'Haunted house', 'Rooftop terrace',
      ],
      impossivel: [
        'Bermuda Triangle', 'Atlantis', 'Area 51', 'Limbo', 'Purgatory', 'Middle of nowhere', 'Twilight zone',
        'Comfort zone', 'Waiting room', 'No man\'s land', 'Underworld', 'Utopia', 'Parallel universe',
        'Black hole', 'Dream world', 'Panic room', 'Lost and found', 'Time zone', 'Blind spot', 'Dead end',
        'Crossroads', 'Rabbit hole',
      ],
    },
  },
  {
    id: 'animais',
    label: 'Animals',
    words: {
      facil: [
        'Dog', 'Cat', 'Horse', 'Cow', 'Pig', 'Chicken', 'Duck', 'Fish', 'Lion', 'Tiger', 'Elephant',
        'Monkey', 'Giraffe', 'Zebra', 'Bear', 'Rabbit', 'Mouse', 'Snake', 'Frog', 'Turtle', 'Bird', 'Butterfly',
        'Bee', 'Spider', 'Shark', 'Dolphin', 'Whale', 'Penguin', 'Owl', 'Sheep', 'Goat',
      ],
      medio: [
        'Kangaroo', 'Koala', 'Panda', 'Polar bear', 'Crocodile', 'Hippo', 'Rhino', 'Gorilla', 'Cheetah',
        'Wolf', 'Fox', 'Squirrel', 'Raccoon', 'Skunk', 'Hedgehog', 'Bat', 'Parrot', 'Flamingo', 'Peacock',
        'Eagle', 'Octopus', 'Jellyfish', 'Starfish', 'Crab', 'Lobster', 'Seal', 'Camel', 'Llama', 'Deer',
        'Moose', 'Ladybug', 'Ant', 'Hamster',
      ],
      dificil: [
        'Platypus', 'Sloth', 'Armadillo', 'Anteater', 'Chameleon', 'Iguana', 'Komodo dragon', 'Narwhal',
        'Walrus', 'Manatee', 'Stingray', 'Hammerhead shark', 'Seahorse', 'Pufferfish', 'Toucan', 'Pelican',
        'Vulture', 'Hummingbird', 'Woodpecker', 'Porcupine', 'Beaver', 'Otter', 'Meerkat', 'Hyena', 'Lemur',
        'Tasmanian devil', 'Wombat', 'Alpaca', 'Bison', 'Scorpion',
      ],
      impossivel: [
        'Axolotl', 'Tardigrade', 'Pangolin', 'Okapi', 'Quokka', 'Capybara', 'Aye-aye', 'Blobfish', 'Dodo',
        'Mammoth', 'Velociraptor', 'Kraken', 'Unicorn', 'Phoenix', 'Yeti', 'Loch Ness monster', 'Mermaid',
        'Werewolf', 'Griffin', 'Pegasus', 'Chupacabra', 'Bigfoot', 'Dragon', 'Sphinx',
      ],
    },
  },
  {
    id: 'objetos',
    label: 'Objects',
    words: {
      facil: [
        'Phone', 'Chair', 'Table', 'Bed', 'Lamp', 'Clock', 'Mirror', 'Umbrella', 'Toothbrush', 'Pillow',
        'Backpack', 'Pencil', 'Book', 'Key', 'Glasses', 'Shoe', 'Hat', 'Cup', 'Spoon', 'Fork', 'Knife',
        'Remote control', 'Television', 'Computer', 'Ball', 'Candle', 'Scissors', 'Wallet', 'Door', 'Towel',
        'Fridge',
      ],
      medio: [
        'Microwave', 'Blender', 'Toaster', 'Vacuum cleaner', 'Hair dryer', 'Headphones', 'Charger',
        'Flashlight', 'Ladder', 'Hammer', 'Screwdriver', 'Stapler', 'Calculator', 'Thermometer', 'Compass',
        'Binoculars', 'Suitcase', 'Sleeping bag', 'Tent', 'Doormat', 'Coat hanger', 'Alarm clock', 'Piggy bank',
        'Teddy bear', 'Rubber duck', 'Snow globe', 'Puzzle', 'Yo-yo', 'Kite', 'Whistle', 'Magnifying glass',
        'Paperclip', 'Sticky note', 'Lunchbox', 'Hourglass', 'Measuring tape',
      ],
      dificil: [
        'Metronome', 'Typewriter', 'Gramophone', 'Sundial', 'Abacus', 'Telescope', 'Stethoscope', 'Periscope',
        'Kaleidoscope', 'Lava lamp', 'Fidget spinner', 'Rubik\'s cube', 'Pogo stick', 'Walkie-talkie',
        'Cassette tape', 'Floppy disk', 'Pager', 'Slide projector', 'Bottle opener', 'Ice pick',
        'Whisk', 'Rolling pin', 'Garlic press', 'Nutcracker', 'Snorkel', 'Weather vane', 'Dreamcatcher',
        'Music box', 'Quill', 'Wax seal', 'Pocket watch',
      ],
      impossivel: [
        'Time machine', 'Invisibility cloak', 'Magic lamp', 'Crystal ball', 'Holy Grail', 'Philosopher\'s stone',
        'Pandora\'s box', 'Trojan horse', 'Rosetta Stone', 'Black box', 'Placebo pill', 'Voodoo doll',
        'Lucky charm', 'Ouija board', 'Message in a bottle', 'Time capsule', 'Fortune cookie', 'Monkey\'s paw',
        'Infinity mirror', 'Perpetual motion machine', 'Self-help book', 'Participation trophy',
      ],
    },
  },
  {
    id: 'profissoes',
    label: 'Jobs',
    words: {
      facil: [
        'Doctor', 'Teacher', 'Police officer', 'Firefighter', 'Nurse', 'Chef', 'Farmer', 'Dentist', 'Pilot',
        'Singer', 'Actor', 'Painter', 'Mail carrier', 'Bus driver', 'Baker', 'Waiter', 'Cashier', 'Hairdresser',
        'Mechanic', 'Builder', 'Vet', 'Astronaut', 'Soldier', 'Clown', 'Lifeguard', 'Scientist',
      ],
      medio: [
        'Lawyer', 'Judge', 'Architect', 'Engineer', 'Journalist', 'Photographer', 'Plumber', 'Electrician',
        'Carpenter', 'Librarian', 'Pharmacist', 'Accountant', 'Detective', 'Magician', 'DJ', 'Influencer',
        'Personal trainer', 'Flight attendant', 'Tour guide', 'Fisherman', 'Gardener', 'Tailor', 'Butcher',
        'Barista', 'Nanny', 'Security guard', 'Taxi driver', 'Programmer', 'Psychologist', 'Surgeon',
        'Referee', 'Coach', 'News anchor',
      ],
      dificil: [
        'Archaeologist', 'Astronomer', 'Paleontologist', 'Geologist', 'Meteorologist', 'Translator',
        'Interpreter', 'Locksmith', 'Blacksmith', 'Beekeeper', 'Taxidermist', 'Stuntman', 'Ventriloquist',
        'Puppeteer', 'Auctioneer', 'Notary', 'Diplomat', 'Undertaker', 'Chimney sweep', 'Lumberjack',
        'Food critic', 'Perfumer', 'Animator', 'Court reporter', 'Air traffic controller',
        'Anesthesiologist', 'Orthodontist', 'Zookeeper',
      ],
      impossivel: [
        'Professional cuddler', 'Ghost writer', 'Ethical hacker', 'Life coach', 'Feng shui consultant',
        'Professional mourner', 'Fortune teller', 'Food stylist', 'Odor tester', 'Crossword constructor',
        'Water slide tester', 'Mystery shopper', 'Body double', 'Foley artist', 'Ice sculptor', 'Hand model',
        'Chief happiness officer', 'Lorem ipsum writer', 'Bounty hunter', 'Royal food taster', 'Town crier',
        'Hermit',
      ],
    },
  },
  {
    id: 'lazer',
    label: 'Sports & leisure',
    words: {
      facil: [
        'Soccer', 'Basketball', 'Tennis', 'Swimming', 'Running', 'Cycling', 'Volleyball', 'Baseball',
        'Football', 'Golf', 'Dancing', 'Video games', 'Chess', 'Cards', 'Board games', 'Hide and seek',
        'Tag', 'Jump rope', 'Fishing', 'Camping', 'Karaoke', 'Picnic', 'Reading', 'Drawing', 'Skateboarding',
        'Bowling',
      ],
      medio: [
        'Surfing', 'Skiing', 'Snowboarding', 'Ice skating', 'Boxing', 'Karate', 'Yoga', 'Hiking',
        'Rock climbing', 'Table tennis', 'Badminton', 'Hockey', 'Rugby', 'Gymnastics', 'Marathon', 'Archery',
        'Darts', 'Pool', 'Mini golf', 'Trampoline', 'Scuba diving', 'Kayaking', 'Horse riding', 'Crossword',
        'Sudoku', 'Jigsaw puzzle', 'Charades', 'Escape game', 'Water polo', 'Frisbee', 'Laser tag',
      ],
      dificil: [
        'Fencing', 'Curling', 'Polo', 'Cricket', 'Lacrosse', 'Squash', 'Handball', 'Triathlon', 'Decathlon',
        'Bobsled', 'Biathlon', 'Pole vault', 'Javelin', 'Shot put', 'Synchronized swimming', 'Parkour',
        'Bungee jumping', 'Skydiving', 'Paragliding', 'Kitesurfing', 'Origami', 'Knitting', 'Pottery',
        'Birdwatching', 'Geocaching', 'Speedcubing', 'Bridge', 'Backgammon', 'Mahjong', 'Dominoes',
      ],
      impossivel: [
        'Chess boxing', 'Quidditch', 'Underwater hockey', 'Extreme ironing', 'Cheese rolling', 'Toe wrestling',
        'Wife carrying', 'Bog snorkeling', 'Competitive eating', 'Speedrunning', 'Photo finish', 'Hat trick',
        'Home run', 'Checkmate', 'Hole in one', 'Personal best', 'Overtime', 'Underdog', 'Beginner\'s luck',
        'Sore loser', 'Spoiler alert',
      ],
    },
  },
  {
    id: 'festa',
    label: 'Party',
    words: {
      facil: [
        'Birthday', 'Wedding', 'Christmas', 'Halloween', 'New Year\'s Eve', 'Easter', 'Concert', 'Balloon',
        'Birthday cake', 'Costume', 'Fireworks', 'Present', 'Candles', 'Dance floor', 'Party hat', 'Pizza party',
        'Sleepover', 'Graduation', 'Invitation', 'Loud music', 'Barbecue', 'Thanksgiving', 'Valentine\'s Day',
        'Pool party',
      ],
      medio: [
        'Baby shower', 'Bachelor party', 'Bridal shower', 'Prom', 'Homecoming', 'Surprise party', 'Toast',
        'Selfie', 'Confetti', 'Karaoke night', 'Parade', 'Carnival', 'Masquerade', 'Gender reveal',
        'Housewarming', 'Block party', 'Potluck', 'Talent show', 'Honeymoon', 'Bouquet', 'Piñata',
        'Trick or treat',
      ],
      dificil: [
        'Best man', 'Maid of honor', 'Flower girl', 'Ring bearer', 'Party favor', 'Guest list', 'Dress code',
        'Gatecrasher', 'Rave', 'Silent disco', 'Conga line', 'Limbo contest', 'Musical chairs', 'Pin the tail',
        'Secret Santa', 'Ugly sweater', 'Mistletoe', 'Egg hunt', 'Jack-o\'-lantern', 'Haunted hayride',
        'Bonfire', 'Garden party', 'Murder mystery dinner', 'Roast',
      ],
      impossivel: [
        'Golden anniversary', 'Silver anniversary', 'Day of the Dead', 'Hanukkah', 'Diwali', 'Lunar New Year',
        'Mardi Gras', 'Holi', 'Burning Man', 'Groundhog Day', 'April Fools\' Day', 'Afterparty',
        'Fashionably late', 'Irish goodbye', 'Third wheel', 'Wallflower', 'Life of the party', 'Party pooper',
        'Small talk', 'Awkward silence',
      ],
    },
  },
  {
    // Bebida: não é um tema na tela. Entra dentro de Party só quando o app libera, como em português.
    id: 'festa18',
    label: 'Party',
    adult: true,
    mergeInto: 'festa',
    words: {
      facil: [
        'Beer', 'Wine', 'Champagne', 'Vodka', 'Whiskey', 'Tequila', 'Rum', 'Happy hour', 'Bar', 'Pub',
        'Hangover', 'Open bar', 'Last call', 'Bartender', 'Bar snacks', 'Ice bucket', 'Cocktail', 'Shot',
        'Beer pong', 'Wine glass', 'Six-pack', 'Cooler',
      ],
      medio: [
        'Mojito', 'Margarita', 'Sangria', 'Cider', 'Gin and tonic', 'Mulled wine', 'Eggnog', 'Sake',
        'Prosecco', 'Liquor', 'Brewery', 'Wine cellar', 'Wine list', 'Round of drinks', 'Pregame', 'Keg',
        'Beer garden', 'Pub crawl', 'Drinking game', 'Bar tab', 'Nightcap', 'Bottle service',
      ],
      dificil: [
        'Negroni', 'Moscow mule', 'Aperol spritz', 'Cuba libre', 'Piña colada', 'Old fashioned', 'Martini',
        'Bloody Mary', 'Craft beer', 'IPA', 'Sommelier', 'Corkscrew', 'Decanter', 'Cocktail shaker', 'Dive bar',
        'Tap room', 'Wine tasting', 'Cork', 'Speakeasy', 'Mixologist', 'Bar stool', 'Designated driver',
      ],
      impossivel: [
        'Terroir', 'Malt', 'Hops', 'Distillery', 'Vintage', 'Tannins', 'Brut', 'Vermouth', 'Bitters', 'Grappa',
        'Mezcal', 'Absinthe', 'Port wine', 'Oktoberfest', 'Prohibition', 'Breathalyzer', 'Single malt',
        'Wine pairing', 'Hair of the dog', 'Beer goggles', 'Liquid courage',
      ],
    },
  },
  {
    id: 'transporte',
    label: 'Transportation',
    words: {
      facil: [
        'Car', 'Bus', 'Bike', 'Train', 'Airplane', 'Boat', 'Motorcycle', 'Taxi', 'Truck', 'Helicopter',
        'Ship', 'Subway', 'Scooter', 'Ambulance', 'Fire truck', 'Police car', 'School bus', 'Skateboard',
        'Tractor', 'Rocket', 'Van', 'Roller skates', 'Canoe',
      ],
      medio: [
        'Limousine', 'Jeep', 'Convertible', 'Pickup truck', 'Tram', 'Cable car', 'Ferry', 'Sailboat', 'Yacht',
        'Jet ski', 'Hot air balloon', 'Submarine', 'Tow truck', 'Garbage truck', 'Camper van', 'Golf cart',
        'Electric scooter', 'Unicycle', 'Tandem bike', 'Speedboat', 'Monorail', 'Double-decker bus', 'Rickshaw',
        'Sled', 'Ski lift', 'Escalator', 'Elevator',
      ],
      dificil: [
        'Hovercraft', 'Zeppelin', 'Glider', 'Seaplane', 'Bulldozer', 'Forklift', 'Steamroller', 'Snowmobile',
        'Gondola', 'Catamaran', 'Tugboat', 'Icebreaker', 'Bullet train', 'Freight train', 'Segway',
        'Penny-farthing', 'Horse-drawn carriage', 'Dog sled', 'Paddle boat', 'Rowboat', 'Space shuttle',
        'Moon rover',
      ],
      impossivel: [
        'Teleporter', 'Flying carpet', 'Batmobile', 'Hyperloop', 'Jetpack', 'Hoverboard',
        'Self-driving car', 'Flying car', 'Magic broomstick', 'Pumpkin carriage', 'Warp drive', 'Wormhole',
        'Space elevator', 'Rush hour', 'Traffic jam', 'Road rage', 'Jet lag', 'Layover', 'Carpool',
        'Backseat driver',
      ],
    },
  },
  {
    id: 'ideias',
    label: 'Feelings & ideas',
    words: {
      facil: [
        'Love', 'Fear', 'Joy', 'Sadness', 'Anger', 'Sleepy', 'Hunger', 'Thirst', 'Cold', 'Heat', 'Luck',
        'Tired', 'Dream', 'Nightmare', 'Friendship', 'Surprise', 'Pain', 'Tickles', 'Laughter', 'Crying',
        'Laziness', 'Boredom', 'Hurry', 'Kiss', 'Hug',
      ],
      medio: [
        'Homesick', 'Jealousy', 'Embarrassment', 'Pride', 'Patience', 'Courage', 'Hope', 'Envy', 'Nervous',
        'Crush', 'Trust', 'Gratitude', 'Freedom', 'Silence', 'Lie', 'Secret', 'Promise', 'Gossip', 'Bad luck',
        'Regret', 'Stubbornness', 'Curiosity', 'Shyness', 'Apology', 'Fame',
      ],
      dificil: [
        'Nostalgia', 'Anxiety', 'Irony', 'Sarcasm', 'Empathy', 'Guilt', 'Grudge', 'Suspicion', 'Ambition',
        'Humility', 'Vanity', 'Tolerance', 'Justice', 'Destiny', 'Intuition', 'Inspiration', 'Creativity',
        'Memory', 'Imagination', 'Routine', 'Habit', 'Tradition', 'Faith', 'Ego', 'Wisdom',
      ],
      impossivel: [
        'Déjà vu', 'Procrastination', 'Butterfly effect', 'Paradox', 'Free will', 'Serendipity', 'Entropy',
        'Placebo', 'Impostor syndrome', 'Secondhand embarrassment', 'Midlife crisis', 'Bureaucracy',
        'Karma', 'Epiphany', 'Melancholy', 'Utopia', 'Dilemma', 'Coincidence', 'Infinity', 'Chaos', 'Gravity',
        'Telepathy', 'Sixth sense', 'FOMO', 'Daylight saving time', 'Schadenfreude',
      ],
    },
  },
];
