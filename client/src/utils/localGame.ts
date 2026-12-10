import { GameState, Player, Card } from "@shared/schema";
import { randomUUID, shuffleInPlace } from "@shared/secureRandom";
import { botPlayerFields, pickBotProfiles } from "@shared/botRoster";

/**
 * Cria um baralho completo (ou múltiplos baralhos)
 */
function createDeck(numberOfDecks: number = 1): Card[] {
  const SUITS = ["hearts", "diamonds", "clubs", "spades"] as const;
  const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const;
  
  const deck: Card[] = [];
  
  // Cria múltiplos baralhos conforme necessário
  for (let deckNum = 0; deckNum < numberOfDecks; deckNum++) {
    SUITS.forEach(suit => {
      RANKS.forEach(rank => {
        deck.push({
          id: randomUUID(),
          suit,
          rank,
          value: getCardValue(rank),
          isFaceUp: false
        });
      });
    });
    
    // Add 2 Jokers per deck
    deck.push({ id: randomUUID(), suit: "spades", rank: "Joker", value: -1, isFaceUp: false });
    deck.push({ id: randomUUID(), suit: "hearts", rank: "Joker", value: -1, isFaceUp: false });
  }
  
  // Shuffle
  shuffleInPlace(deck);
  
  return deck;
}

/**
 * Retorna o valor da carta
 */
function getCardValue(rank: string): number {
  if (rank === "Joker") return -1;
  if (rank === "K") return 0;
  if (rank === "A") return 1;
  if (rank === "J") return 11;
  if (rank === "Q") return 12;
  return Number.parseInt(rank) || 0;
}

/**
 * Cria jogadores bots
 */
function createBotPlayers(count: number, difficulty: "easy" | "medium" | "hard"): Player[] {
  // Nome, ícone e raridade vêm do elenco; os raros só aparecem nas dificuldades mais altas
  const profiles = pickBotProfiles(count, difficulty);
  return Array.from({ length: count }).map((_, i) => ({
    id: randomUUID(),
    name: `Bot ${i + 1}`,
    ...(profiles[i] ? botPlayerFields(profiles[i]) : {}),
    isBot: true,
    isConnected: true,
    hand: [],
    score: 0,
    knownCards: {}
  }));
}

/**
 * Inicializa uma partida offline contra bots
 */
export function createOfflineGame(
  playerName: string,
  botCount: number,
  botDifficulty: "easy" | "medium" | "hard",
  /** Regras e torneio (offline, escolhidos ao criar; na revanche, herdados da partida anterior) */
  extras: Pick<GameState, "rules" | "tournament"> = {},
): { gameState: GameState; playerId: string } {
  const playerId = randomUUID();
  
  // Cria jogador humano
  const humanPlayer: Player = {
    id: playerId,
    name: playerName,
    isBot: false,
    isConnected: true,
    hand: [],
    score: 0,
    knownCards: {} // Todas as cartas começam viradas conforme as regras
  };
  
  // Cria bots
  const botPlayers = createBotPlayers(botCount, botDifficulty);
  
  // Combina jogadores (humano primeiro)
  const players = [humanPlayer, ...botPlayers];
  
  // Cria baralho baseado no número de jogadores
  // Para cada jogador adicional além de 2, adiciona mais um baralho completo
  const numberOfDecks = Math.max(1, Math.ceil(players.length / 2));
  const deck = createDeck(numberOfDecks);
  
  players.forEach(player => {
    player.hand = [];
    for (let i = 0; i < 4; i++) {
      const card = deck.pop();
      if (card) {
        player.hand.push(card);
      }
    }
  });
  
  // Cria estado inicial do jogo
  // Garante que há pelo menos uma carta na pilha de descarte
  const topDiscard = deck.pop();
  const gameState: GameState = {
    deck,
    discardPile: topDiscard ? [topDiscard] : [],
    players,
    currentPlayerIndex: 0,
    turnPhase: "draw",
    drawnCard: null,
    drawnFromDiscard: false,
    round: 1,
    winnerId: null,
    logs: [`Game started! ${playerName} vs ${botCount} bot(s). Deck size: ${deck.length + 1} cards (${numberOfDecks} deck${numberOfDecks > 1 ? 's' : ''})`],
    finalRoundDeclarerId: null,
    isFinalRound: false,
    ...(extras.rules ? { rules: extras.rules } : {}),
    ...(extras.tournament ? { tournament: extras.tournament } : {}),
  };
  
  return { gameState, playerId };
}

