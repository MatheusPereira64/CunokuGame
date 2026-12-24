import { BOT_LINE_KEYS, botLineOf, type BotLineKey } from "@shared/emotes";

type Lang = "pt" | "es" | "en";
/** Na ordem de BOT_LINE_KEYS: início, vitória, derrota, Cunoku, 2 de quando é atingido e 2 de quando ataca. */
type Lines = readonly [string, string, string, string, string, string, string, string];

/** Falas de cada bot do elenco. Curtas: o balão tem espaço para umas três linhas. */
export const BOT_LINES: Record<Lang, Record<string, Lines>> = {
  pt: {
    mimi: ["Miau! Vamos brincar?", "Ronrom... venci!", "Vou lamber as feridas.", "Miau! Cunoku!", "Fsss! Tira a pata!", "Minha carta não é novelo!", "Só uma patadinha...", "Achei, é meu!"],
    bambu: ["Com calma, sem pressa.", "Devagar se vai longe.", "Tudo bem, hora do lanche.", "Pensei bem: Cunoku.", "Ei, eu estava comendo.", "Respira, Bambu, respira...", "Com licença, sim?", "Nem doeu, viu?"],
    tico: ["Oba, bagunça!", "Uh uh! Ganhei!", "Escorreguei na banana!", "Cunoku! Uh uh ah ah!", "Ei, quem mexeu aqui?", "Isso é macaquice!", "Bagunça geral!", "Pega que eu quero ver!"],
    rubi: ["Que mesa apetitosa...", "Esperteza ganha jogo.", "Fui passada para trás!", "Já calculei: Cunoku.", "Essa eu não farejei.", "Truque meu não vale!", "Obrigada pela carta!", "Caiu direitinho."],
    dakota: ["Esta mesa é pequena...", "Mais rápido do Oeste!", "Hoje o xerife foi você.", "Mãos ao alto: Cunoku!", "Isso é um assalto!", "Vai ter duelo!", "Saquei primeiro!", "Bang! Essa doeu."],
    nimbus: ["Apertem os cintos!", "Pouso perfeito!", "Mayday, mayday...", "Torre, aqui é Cunoku!", "Turbulência à frente!", "Perdi altitude!", "Manobra arriscada!", "Segura essa rajada!"],
    coral: ["Vamos mergulhar!", "Achei o tesouro!", "Fiquei sem ar...", "Do fundo do mar: Cunoku!", "Fisgaram a minha carta!", "Que onda foi essa?", "Peixe na rede!", "Maré virou, hein?"],
    bingo: ["Façam suas apostas!", "Ha! A sorte riu de mim!", "A piada fui eu!", "Rufem tambores: Cunoku!", "Essa foi sem graça!", "Cadê a minha carta? Ha!", "Truque novo! Gostou?", "Palhaçada das boas!"],
    kage: ["...", "Você nem me viu.", "Volto para as sombras.", "Silêncio. Cunoku.", "Alguém me seguiu.", "Bom golpe.", "Já estive na sua mão.", "Sem barulho."],
    "capitao-rum": ["Içar velas, marujos!", "O tesouro é meu! Arrr!", "Afundaram meu navio!", "Terra à vista! Cunoku!", "Motim a bordo!", "Você vai para a prancha!", "Saque pirata!", "Fogo nos canhões!"],
    lupa: ["Temos um caso aqui.", "Caso encerrado.", "Deixei passar uma pista.", "Elementar: Cunoku.", "Curioso... muito curioso.", "Vou anotar o suspeito.", "Provas confiscadas!", "Eu já sabia."],
    nevoa: ["O caldeirão já ferve...", "Estava nas cartas.", "Meu feitiço falhou!", "As brumas dizem: Cunoku.", "Quem ousa me enfeitiçar?", "Vai virar sapo!", "Um toque de magia...", "Sinta a maldição!"],
    cometa: ["Contagem: 3, 2, 1...", "Um salto para a vitória!", "Perdi o sinal...", "Decolagem: Cunoku!", "Chuva de meteoros!", "Saí de órbita!", "Impacto direto!", "Abrindo caminho!"],
    ronin: ["Que seja um bom duelo.", "Honra ao vencido.", "Lutou com honra.", "Um só golpe: Cunoku.", "Minha guarda falhou.", "Não esquecerei isso.", "Corte limpo.", "Nada pessoal."],
    "conde-coringa": ["Boa noite, mortais.", "Que vitória deliciosa.", "Já é quase de manhã...", "A última mordida: Cunoku.", "Isso foi alho?", "Que ousadia, mortal!", "Só uma mordidinha.", "Sua mão cheira bem."],
    arcano: ["A aula vai começar.", "Como eu previ.", "Preciso reler o grimório.", "Abracadabra: Cunoku!", "Contrafeitiço, já!", "Magia ousada, a sua.", "Observe e aprenda.", "Agora você vê...", ],
    k0: ["Sistema iniciado.", "Vitória: 100%.", "Erro. Recalculando.", "Cálculo final: Cunoku.", "Intrusão detectada.", "Dano registrado.", "Alvo processado.", "Troca otimizada."],
    "rei-dragao": ["Quem ousa me desafiar?", "Curvem-se ao dragão!", "Minha chama se apagou.", "ROAR! Cunoku!", "Você acordou a fera!", "Vai virar cinza!", "Sinta o meu fogo!", "Mais um para o tesouro."],
    rainha: ["Podem se sentar.", "A coroa fica comigo.", "Cortem... as cartas!", "Ordem real: Cunoku!", "Que insolência!", "Guardas! Guardas!", "Um presente da realeza.", "Aceite, é uma ordem."],
    zyx: ["Saudações, terráqueos.", "Humanos são previsíveis.", "Isso não estava no plano.", "Bip bop: Cunoku.", "Tecnologia primitiva!", "Interferência humana!", "Abdução concluída.", "Já li a sua mente."],
    imperador: ["O trono do dragão espera.", "A dinastia prospera!", "Até impérios caem.", "Por decreto: Cunoku!", "Ousa tocar no meu tesouro?", "A muralha foi cruzada!", "Um tributo ao império.", "O império avança."],
    floco: ["Feliz Natal! Vamos jogar?", "Que presentão!", "Estou derretendo...", "Ho ho ho! Cunoku!", "Brrr! Que frieza!", "Lá se foi meu nariz!", "Bola de neve!", "Presente para você!"],
  },
  es: {
    mimi: ["¡Miau! ¿Jugamos?", "Ronroneo... ¡gané!", "Voy a lamerme las heridas.", "¡Miau! ¡Cunoku!", "¡Fsss! ¡Quita la pata!", "¡Mi carta no es un ovillo!", "Solo un zarpacito...", "¡Lo encontré, es mío!"],
    bambu: ["Con calma, sin prisa.", "Despacio se llega lejos.", "Está bien, hora de comer.", "Lo pensé bien: Cunoku.", "Oye, estaba comiendo.", "Respira, Bambu, respira...", "Con permiso, ¿sí?", "Ni dolió, ¿ves?"],
    tico: ["¡Yupi, desorden!", "¡Uh uh! ¡Gané!", "¡Pisé la banana!", "¡Cunoku! ¡Uh uh ah ah!", "Oye, ¿quién tocó aquí?", "¡Eso es una monería!", "¡Desorden total!", "¡Atrápala si puedes!"],
    rubi: ["Qué mesa tan apetitosa...", "La astucia gana partidas.", "¡Me la jugaron!", "Ya lo calculé: Cunoku.", "Eso no lo olfateé.", "¡Mis trucos no valen!", "¡Gracias por la carta!", "Caíste redondito."],
    dakota: ["Esta mesa es pequeña...", "¡El más rápido del Oeste!", "Hoy el sheriff eres tú.", "¡Manos arriba: Cunoku!", "¡Esto es un asalto!", "¡Habrá duelo!", "¡Desenfundé primero!", "¡Bang! Esa dolió."],
    nimbus: ["¡Abróchense los cinturones!", "¡Aterrizaje perfecto!", "Mayday, mayday...", "¡Torre, aquí Cunoku!", "¡Turbulencia adelante!", "¡Perdí altura!", "¡Maniobra arriesgada!", "¡Aguanta esta ráfaga!"],
    coral: ["¡Vamos a bucear!", "¡Encontré el tesoro!", "Me quedé sin aire...", "Desde el fondo: ¡Cunoku!", "¡Pescaron mi carta!", "¿Qué ola fue esa?", "¡Pez en la red!", "Cambió la marea, ¿eh?"],
    bingo: ["¡Hagan sus apuestas!", "¡Ja! ¡La suerte se rio!", "¡El chiste fui yo!", "Redoble: ¡Cunoku!", "¡Eso no tuvo gracia!", "¿Y mi carta? ¡Ja!", "¡Truco nuevo! ¿Te gustó?", "¡Payasada de las buenas!"],
    kage: ["...", "Ni me viste.", "Vuelvo a las sombras.", "Silencio. Cunoku.", "Alguien me siguió.", "Buen golpe.", "Ya estuve en tu mano.", "Sin ruido."],
    "capitao-rum": ["¡Icen velas, marineros!", "¡El tesoro es mío! ¡Arrr!", "¡Hundieron mi barco!", "¡Tierra a la vista! ¡Cunoku!", "¡Motín a bordo!", "¡Vas a la plancha!", "¡Saqueo pirata!", "¡Fuego los cañones!"],
    lupa: ["Tenemos un caso aquí.", "Caso cerrado.", "Se me pasó una pista.", "Elemental: Cunoku.", "Curioso... muy curioso.", "Anotaré al sospechoso.", "¡Pruebas confiscadas!", "Ya lo sabía."],
    nevoa: ["El caldero ya hierve...", "Estaba en las cartas.", "¡Mi hechizo falló!", "La niebla dice: Cunoku.", "¿Quién osa hechizarme?", "¡Serás un sapo!", "Un toque de magia...", "¡Siente la maldición!"],
    cometa: ["Cuenta: 3, 2, 1...", "¡Un salto a la victoria!", "Perdí la señal...", "Despegue: ¡Cunoku!", "¡Lluvia de meteoros!", "¡Me salí de órbita!", "¡Impacto directo!", "¡Abriendo camino!"],
    ronin: ["Que sea un buen duelo.", "Honor al vencido.", "Luchaste con honor.", "Un solo golpe: Cunoku.", "Mi guardia falló.", "No lo olvidaré.", "Corte limpio.", "Nada personal."],
    "conde-coringa": ["Buenas noches, mortales.", "Qué victoria deliciosa.", "Ya casi amanece...", "El último mordisco: Cunoku.", "¿Eso fue ajo?", "¡Qué osadía, mortal!", "Solo un mordisquito.", "Tu mano huele bien."],
    arcano: ["La clase va a empezar.", "Como lo predije.", "Debo releer el grimorio.", "Abracadabra: ¡Cunoku!", "¡Contrahechizo, ya!", "Magia audaz, la tuya.", "Observa y aprende.", "Ahora lo ves..."],
    k0: ["Sistema iniciado.", "Victoria: 100%.", "Error. Recalculando.", "Cálculo final: Cunoku.", "Intrusión detectada.", "Daño registrado.", "Objetivo procesado.", "Cambio optimizado."],
    "rei-dragao": ["¿Quién osa desafiarme?", "¡Inclínense ante el dragón!", "Mi llama se apagó.", "¡ROAR! ¡Cunoku!", "¡Despertaste a la fiera!", "¡Serás ceniza!", "¡Siente mi fuego!", "Uno más para el tesoro."],
    rainha: ["Pueden sentarse.", "La corona es mía.", "¡Corten... las cartas!", "Orden real: ¡Cunoku!", "¡Qué insolencia!", "¡Guardias! ¡Guardias!", "Un regalo de la realeza.", "Acéptalo, es una orden."],
    zyx: ["Saludos, terrícolas.", "Humanos predecibles.", "Eso no estaba en el plan.", "Bip bop: Cunoku.", "¡Tecnología primitiva!", "¡Interferencia humana!", "Abducción completa.", "Ya leí tu mente."],
    imperador: ["El trono del dragón espera.", "¡La dinastía prospera!", "Hasta los imperios caen.", "Por decreto: ¡Cunoku!", "¿Osas tocar mi tesoro?", "¡Cruzaron la muralla!", "Un tributo al imperio.", "El imperio avanza."],
    floco: ["¡Feliz Navidad! ¿Jugamos?", "¡Qué regalazo!", "Me estoy derritiendo...", "¡Jo jo jo! ¡Cunoku!", "¡Brrr! ¡Qué frialdad!", "¡Adiós a mi nariz!", "¡Bola de nieve!", "¡Un regalo para ti!"],
  },
  en: {
    mimi: ["Meow! Wanna play?", "Purr... I won!", "Off to lick my wounds.", "Meow! Cunoku!", "Hiss! Paws off!", "My card isn't yarn!", "Just a little swipe...", "Found it, it's mine!"],
    bambu: ["Easy now, no rush.", "Slow and steady wins.", "That's fine, snack time.", "I thought it over: Cunoku.", "Hey, I was eating.", "Breathe, Bambu, breathe...", "Excuse me, please.", "See? Didn't hurt."],
    tico: ["Yay, time for a mess!", "Ooh ooh! I won!", "Slipped on a banana!", "Cunoku! Ooh ooh ah ah!", "Hey, who touched this?", "No monkey business!", "Total mess!", "Catch it if you can!"],
    rubi: ["What a tasty table...", "Clever wins games.", "I got outfoxed!", "All worked out: Cunoku.", "Didn't sniff that one out.", "Hey, tricks are my thing!", "Thanks for the card!", "You fell right for it."],
    dakota: ["This table's too small...", "Fastest in the West!", "You're the sheriff today.", "Hands up: Cunoku!", "This is a robbery!", "I call a duel!", "I drew first!", "Bang! That one hurt."],
    nimbus: ["Fasten your seatbelts!", "Perfect landing!", "Mayday, mayday...", "Tower, this is Cunoku!", "Turbulence ahead!", "Losing altitude!", "Risky maneuver!", "Hold on to this gust!"],
    coral: ["Let's dive in!", "Found the treasure!", "Out of air...", "From the deep: Cunoku!", "They hooked my card!", "Where'd that wave come from?", "Fish in the net!", "The tide turned, huh?"],
    bingo: ["Place your bets!", "Ha! Luck laughed with me!", "The joke's on me!", "Drumroll: Cunoku!", "That wasn't funny!", "Where's my card? Ha!", "New trick! Like it?", "Now that's clowning!"],
    kage: ["...", "You never saw me.", "Back to the shadows.", "Silence. Cunoku.", "I was followed.", "Good strike.", "I've been in your hand.", "Without a sound."],
    "capitao-rum": ["Hoist the sails, mates!", "The treasure's mine! Arrr!", "They sank my ship!", "Land ho! Cunoku!", "Mutiny on board!", "You'll walk the plank!", "Pirate plunder!", "Fire the cannons!"],
    lupa: ["We have a case here.", "Case closed.", "I missed a clue.", "Elementary: Cunoku.", "Curious... very curious.", "Noting down the suspect.", "Evidence seized!", "I knew it all along."],
    nevoa: ["The cauldron is boiling...", "It was in the cards.", "My spell failed!", "The mist says: Cunoku.", "Who dares hex me?", "You'll be a toad!", "A touch of magic...", "Feel the curse!"],
    cometa: ["Countdown: 3, 2, 1...", "One leap to victory!", "Lost the signal...", "Liftoff: Cunoku!", "Meteor shower!", "Knocked out of orbit!", "Direct impact!", "Coming through!"],
    ronin: ["May it be a good duel.", "Honor to the defeated.", "You fought with honor.", "A single strike: Cunoku.", "My guard slipped.", "I won't forget this.", "Clean cut.", "Nothing personal."],
    "conde-coringa": ["Good evening, mortals.", "What a delicious victory.", "It's almost dawn...", "The final bite: Cunoku.", "Was that garlic?", "How bold, mortal!", "Just a little bite.", "Your hand smells good."],
    arcano: ["Class is about to begin.", "Just as I foresaw.", "Back to the grimoire.", "Abracadabra: Cunoku!", "Counterspell, now!", "Bold magic you have.", "Watch and learn.", "Now you see it..."],
    k0: ["System online.", "Victory: 100%.", "Error. Recalculating.", "Final result: Cunoku.", "Intrusion detected.", "Damage logged.", "Target processed.", "Trade optimized."],
    "rei-dragao": ["Who dares challenge me?", "Bow to the dragon!", "My flame went out.", "ROAR! Cunoku!", "You woke the beast!", "You'll be ashes!", "Feel my fire!", "One more for the hoard."],
    rainha: ["You may be seated.", "The crown stays with me.", "Off with... the cards!", "Royal order: Cunoku!", "What insolence!", "Guards! Guards!", "A royal gift.", "Take it, that's an order."],
    zyx: ["Greetings, earthlings.", "Humans are predictable.", "That wasn't the plan.", "Beep boop: Cunoku.", "Primitive technology!", "Human interference!", "Abduction complete.", "I've read your mind."],
    imperador: ["The dragon throne awaits.", "The dynasty thrives!", "Even empires fall.", "By decree: Cunoku!", "You dare touch my treasure?", "They crossed the wall!", "A tribute to the empire.", "The empire advances."],
    floco: ["Merry Christmas! Let's play?", "What a gift!", "I'm melting...", "Ho ho ho! Cunoku!", "Brrr! That's cold!", "There goes my nose!", "Snowball!", "A present for you!"],
  },
};

/** Texto da fala própria de um bot no idioma de quem lê, ou undefined se o sinal não for uma. */
export function botLineText(signal: string, lang: Lang): string | undefined {
  const line = botLineOf(signal);
  return line && BOT_LINES[lang][line.botId]?.[(BOT_LINE_KEYS as readonly BotLineKey[]).indexOf(line.key)];
}
