import { Card, GameState, Player, Rank, RANKS, SUITS } from "@shared/schema";
import { finalRoundsOf, powerEnabled, settleTournament } from "@shared/roomRules";
import { decideWinner } from "@shared/teams";
import { rememberAbilityReveal } from "@shared/botMemory";
import { seededRandom, stateRandom } from "@shared/seededRandom";

import { randomFloat, randomInt, shuffleInPlace } from "@shared/secureRandom";
import {
  abilityTouchesSealedCard,
  applyForcedTrade,
  applyQueen,
  applySeal,
  applyWind,
  drawForPower,
  HAND_LIMIT,
  judgeFreeDiscard,
  resolveAbilityTargets,
  moveToNextPlayer,
  skipNextTurn,
  isSealed,
  JOKER_REVEAL_MS,
  KING_REVEAL_MS,
  recordSwap,
  replaceableIndexes,
  revealCards,
  withFreshId,
  type CardReveal,
  PEEK_REVEAL_MS,
} from "@shared/cardPowers";

type AbilityResult = {
  success: boolean;
  message: string;
  privateInfo?: { card: Card; playerName: string };
  swapInfo?: { player1Name: string; player1CardIndex: number; player2Name: string; player2CardIndex: number };
  reveal?: CardReveal[];
};

type PrivateReveal = { playerId: string; reveals: CardReveal[]; durationMs: number };

type ActionResult = {
  privateReveal?: PrivateReveal;
  newState: GameState;
  privateMessage?: { playerId: string; message: string; card?: Card; playerName?: string; targetPlayerId?: string; targetCardIndex?: number };
  swapInfo?: { player1Id: string; player1Name: string; player1CardIndex: number; player2Id: string; player2Name: string; player2CardIndex: number };
};

export class GameLogic {
  static createInitialState(
    players: Player[],
    options: { seed?: string; dailyDay?: string } & Pick<GameState, "rules" | "tournament"> = {},
  ): GameState {
    // Cria baralho baseado no número de jogadores
    // Para cada jogador adicional além de 2, adiciona mais um baralho completo
    const numberOfDecks = Math.max(1, Math.ceil(players.length / 2));
    const deck = this.createDeck(numberOfDecks, options.seed ? seededRandom(options.seed) : randomFloat);
    
    // Deal 4 cards to each player
    players.forEach(p => {
      p.hand = [];
      for (let i = 0; i < 4; i++) {
        const card = deck.pop();
        if (card) {
          card.ownerId = p.id;
          p.hand.push(card);
        }
      }
      // Rule: "Cartas sempre do lado aveso para ninguem ver" - todas as cartas começam viradas
      p.knownCards = {}; 
    });

    return {
      deck,
      discardPile: [deck.pop()!], // Start with one discarded
      players,
      currentPlayerIndex: 0,
      turnPhase: "draw",
      drawnCard: null,
      drawnFromDiscard: false,
      round: 1,
      winnerId: null,
      logs: [`Game started! Deck size: ${deck.length + 1} cards (${numberOfDecks} deck${numberOfDecks > 1 ? 's' : ''})`],
      finalRoundDeclarerId: null,
      isFinalRound: false,
      ...(options.seed ? { seed: options.seed } : {}),
      ...(options.dailyDay ? { dailyDay: options.dailyDay } : {}),
      ...(options.rules ? { rules: options.rules } : {}),
      ...(options.tournament ? { tournament: options.tournament } : {}),
    };
  }

  static createDeck(numberOfDecks: number = 1, random: () => number = randomFloat): Card[] {
    const deck: Card[] = [];
    
    // Cria múltiplos baralhos conforme necessário
    for (let deckNum = 0; deckNum < numberOfDecks; deckNum++) {
      SUITS.forEach(suit => {
        RANKS.forEach(rank => {
          if (rank === "Joker") return; // Handle jokers separately
          deck.push({
            id: crypto.randomUUID(),
            suit,
            rank,
            value: this.getCardValue(rank),
            isFaceUp: false
          });
        });
      });
      // Add 2 Jokers per deck
      deck.push({ id: crypto.randomUUID(), suit: "spades", rank: "Joker", value: -1, isFaceUp: false });
      deck.push({ id: crypto.randomUUID(), suit: "hearts", rank: "Joker", value: -1, isFaceUp: false });
    }

    shuffleInPlace(deck, random);
    return deck;
  }

  static getCardValue(rank: Rank): number {
    if (rank === "Joker") return -1;
    if (rank === "K") return 0;
    if (rank === "A") return 1;
    if (rank === "J") return 11;
    if (rank === "Q") return 12;
    return Number.parseInt(rank) || 0;
  }

  static handleAbility(
    state: GameState,
    rank: Rank,
    sourceId: string,
    targetId?: string,
    cardIdx?: number,
    targetCardIdx?: number,
    targetPlayerId2?: string,
    targetCardIdx2?: number
  ): AbilityResult {
    const sourcePlayer = state.players.find(p => p.id === sourceId);
    if (!sourcePlayer) return { success: false, message: "Source player not found" };
    if (rank === "7" || rank === "8") return this.peekOwnCard(state, sourcePlayer, sourceId, targetId, cardIdx);
    if (rank === "5" || rank === "6") return this.peekOpponentCard(state, sourceId, targetId, cardIdx);
    if (rank === "A" || rank === "2") return this.windOnOpponent(state, sourceId, targetId);
    if (rank === "3" || rank === "4") {
      return applySeal(state, sourceId, targetId, cardIdx)
        ? { success: true, message: "Sealed" }
        : { success: false, message: "Invalid target for seal" };
    }
    if (rank === "Q") {
      const target = state.players.find(p => p.id === targetId);
      if (!target || target.id === sourceId) return { success: false, message: "Invalid target for queen" };
      applyQueen(state, sourcePlayer, target, stateRandom(state, "queen"));
      return { success: true, message: "Queen" };
    }
    if (rank === "K") {
      if (!targetId || !state.players.some(p => p.id === targetId)) return { success: false, message: "Invalid target for king" };
      return { success: true, message: "King", reveal: revealCards(state, [targetId]) };
    }
    if (rank === "9" || rank === "10") {
      return this.swapByRank(state, sourcePlayer, sourceId, targetId, cardIdx, targetCardIdx, targetPlayerId2, targetCardIdx2);
    }
    return { success: false, message: "No ability for this card" };
  }

  private static peekOwnCard(state: GameState, sourcePlayer: Player, sourceId: string, targetId?: string, cardIdx?: number): AbilityResult {
    if (!targetId || targetId !== sourceId || cardIdx === undefined) {
      return { success: false, message: "Invalid target for peek own card" };
    }
    if (cardIdx < 0 || cardIdx >= sourcePlayer.hand.length) {
      return { success: false, message: "Invalid card index" };
    }
    sourcePlayer.knownCards[cardIdx.toString()] = true;
    const card = sourcePlayer.hand[cardIdx];
    const now = Date.now();
    const active = Object.entries(state.peekUntil ?? {}).filter(([, until]) => until > now);
    state.peekUntil = { ...Object.fromEntries(active), [card.id]: now + PEEK_REVEAL_MS };
    return { success: true, message: `You peeked at your card: ${card.rank} of ${card.suit}` };
  }

  private static peekOpponentCard(state: GameState, sourceId: string, targetId?: string, cardIdx?: number): AbilityResult {
    if (!targetId || targetId === sourceId || cardIdx === undefined) {
      return { success: false, message: "Invalid target for peek opponent card" };
    }
    const targetPlayer = state.players.find(p => p.id === targetId);
    if (!targetPlayer) return { success: false, message: "Target player not found" };
    if (cardIdx < 0 || cardIdx >= targetPlayer.hand.length) {
      return { success: false, message: "Invalid card index" };
    }
    return {
      success: true,
      message: `You peeked at ${targetPlayer.name}'s card`,
      privateInfo: { card: targetPlayer.hand[cardIdx], playerName: targetPlayer.name },
    };
  }

  /**
   * Vento: embaralha a mão de um oponente, que esquece o que sabia sobre ela.
   * Os ids mudam porque cartas mascaradas mantêm o id, que entregaria a nova posição de cada uma.
   */
  private static windOnOpponent(state: GameState, sourceId: string, targetId?: string): AbilityResult {
    if (!targetId || targetId === sourceId) return { success: false, message: "Invalid target for wind" };
    const target = state.players.find(p => p.id === targetId);
    if (!target) return { success: false, message: "Target player not found" };
    applyWind(state, sourceId, target, stateRandom(state, "wind"));
    return { success: true, message: `Wind on ${target.name}` };
  }

  private static swapByRank(
    state: GameState,
    sourcePlayer: Player,
    sourceId: string,
    targetId?: string,
    cardIdx?: number,
    targetCardIdx?: number,
    targetPlayerId2?: string,
    targetCardIdx2?: number,
  ): AbilityResult {
    if (targetPlayerId2) return this.swapBetweenPlayers(state, sourcePlayer, targetId, targetPlayerId2, cardIdx, targetCardIdx2);
    if (targetId && targetId !== sourceId) return this.swapWithOpponent(state, sourcePlayer, targetId, cardIdx, targetCardIdx);
    return { success: false, message: "No ability for this card" };
  }

  private static swapBetweenPlayers(
    state: GameState,
    sourcePlayer: Player,
    targetId: string | undefined,
    targetPlayerId2: string,
    cardIdx?: number,
    targetCardIdx2?: number,
  ): AbilityResult {
    const player1 = state.players.find(p => p.id === targetId);
    const player2 = state.players.find(p => p.id === targetPlayerId2);
    if (!player1 || !player2 || player1.id === player2.id) {
      return { success: false, message: "Must select two different players to swap" };
    }
    const cardIdx1 = cardIdx ?? randomInt(player1.hand.length);
    const cardIdx2 = targetCardIdx2 ?? randomInt(player2.hand.length);
    if (cardIdx1 < 0 || cardIdx1 >= player1.hand.length || cardIdx2 < 0 || cardIdx2 >= player2.hand.length) {
      return { success: false, message: "Invalid card indices for swap" };
    }
    return this.exchangeCards(state, sourcePlayer, player1, cardIdx1, player2, cardIdx2, true);
  }

  private static swapWithOpponent(
    state: GameState,
    sourcePlayer: Player,
    targetId: string,
    cardIdx?: number,
    targetCardIdx?: number,
  ): AbilityResult {
    const targetPlayer = state.players.find(p => p.id === targetId);
    if (!targetPlayer) return { success: false, message: "Target player not found" };
    const sourceCardIdx = cardIdx ?? randomInt(sourcePlayer.hand.length);
    const finalTargetCardIdx = targetCardIdx ?? randomInt(targetPlayer.hand.length);
    if (sourceCardIdx < 0 || sourceCardIdx >= sourcePlayer.hand.length || finalTargetCardIdx < 0 || finalTargetCardIdx >= targetPlayer.hand.length) {
      return { success: false, message: "Invalid card indices for swap" };
    }
    return this.exchangeCards(state, sourcePlayer, sourcePlayer, sourceCardIdx, targetPlayer, finalTargetCardIdx, false);
  }

  private static exchangeCards(
    state: GameState,
    sourcePlayer: Player,
    player1: Player,
    cardIdx1: number,
    player2: Player,
    cardIdx2: number,
    nameBothPlayers: boolean,
  ): AbilityResult {
    const card1 = player1.hand[cardIdx1];
    const card2 = player2.hand[cardIdx2];
    player1.hand[cardIdx1] = card2;
    player2.hand[cardIdx2] = card1;
    delete player1.knownCards[cardIdx1.toString()];
    delete player2.knownCards[cardIdx2.toString()];
    recordSwap(state, player1, cardIdx1, player2, cardIdx2);
    const message = nameBothPlayers
      ? `${sourcePlayer.name} swapped card ${cardIdx1 + 1} of ${player1.name} with card ${cardIdx2 + 1} of ${player2.name}`
      : `${sourcePlayer.name} swapped card ${cardIdx1 + 1} with card ${cardIdx2 + 1} of ${player2.name}`;
    return {
      success: true,
      message,
      swapInfo: {
        player1Name: player1.name,
        player1CardIndex: cardIdx1 + 1,
        player2Name: player2.name,
        player2CardIndex: cardIdx2 + 1,
      },
    };
  }

  private static finishBecauseDeckEmpty(newState: GameState, message: string): ActionResult {
    newState.turnPhase = "finished";
    this.calculateFinalScores(newState);
    newState.logs.push(message);
    return { newState };
  }

  private static advanceTurn(newState: GameState) {
    if (moveToNextPlayer(newState)) return;
    newState.turnPhase = "finished";
    this.calculateFinalScores(newState);
  }

  private static reindexKnownCards(player: Player, removedIndex: number) {
    delete player.knownCards[removedIndex.toString()];
    const newKnownCards: Record<string, boolean> = {};
    Object.keys(player.knownCards).forEach((key) => {
      const idx = Number.parseInt(key);
      if (idx < removedIndex) newKnownCards[key] = true;
      else if (idx > removedIndex) newKnownCards[(idx - 1).toString()] = true;
    });
    player.knownCards = newKnownCards;
  }

  static processAction(state: GameState, action: any, playerId: string): ActionResult {
    const newState: GameState = structuredClone(state);
    const playerIndex = newState.players.findIndex((p: Player) => p.id === playerId);
    if (playerIndex === -1) return { newState: state };

    const player = newState.players[playerIndex];
    switch (action.type) {
      case "draw_deck":
        return this.drawFromDeck(newState, playerIndex);
      case "discard_drawn":
        return this.discardDrawnCard(newState, playerIndex, playerId);
      case "replace_card":
        return this.replaceDrawnCard(newState, player, action, playerId, playerIndex);
      case "use_ability": {
        const resolved = resolveAbilityTargets(newState, action);
        return resolved ? this.applyDrawnAbility(newState, resolved, playerId, playerIndex) : { newState };
      }
      case "matched_discard":
      case "discard_from_hand":
        return this.freeDiscard(newState, player, action, playerIndex);
      case "declare_finish":
        return this.declareFinish(newState, playerId, playerIndex);
      default:
        return { newState };
    }
  }


  private static drawFromDeck(newState: GameState, playerIndex: number): ActionResult {
    if (newState.deck.length === 0) {
      if (newState.discardPile.length <= 1) {
        return this.finishBecauseDeckEmpty(newState, "Baralho acabou! Jogo finalizado.");
      }
      const topDiscard = newState.discardPile.pop();
      newState.deck = newState.discardPile.map(withFreshId);
      newState.discardPile = topDiscard ? [topDiscard] : [];
      shuffleInPlace(newState.deck, stateRandom(newState, "reshuffle"));
      newState.logs.push("Baralho reciclado e embaralhado");
    }
    const drawnCard = newState.deck.pop();
    if (!drawnCard) return this.finishBecauseDeckEmpty(newState, "Baralho acabou! Jogo finalizado.");
    newState.drawnCard = drawnCard;
    newState.drawnFromDiscard = false;
    newState.turnPhase = "action";
    newState.logs.push(`${newState.players[playerIndex].name} comprou uma carta do baralho`);
    return { newState };
  }


  private static discardDrawnCard(newState: GameState, playerIndex: number, playerId: string): ActionResult {
    if (!newState.drawnCard) return { newState };
    // Valete obriga a substituir, salvo se todas as cartas da mão estiverem seladas
    if (newState.forcedReplace && replaceableIndexes(newState, newState.players[playerIndex]).length > 0) {
      return { newState };
    }
    const discardedCard = newState.drawnCard;
    newState.discardPile.push(discardedCard);
    newState.drawnCard = null;
    newState.drawnFromDiscard = false;
    newState.forcedReplace = false;
    newState.jokerRevealed = false;
    newState.turnPhase = "draw";
    newState.logs.push(`${newState.players[playerIndex].name} descartou a carta ${discardedCard.rank} de ${discardedCard.suit}`);
    this.advanceTurn(newState);
    return { newState };
  }

  private static replaceDrawnCard(newState: GameState, player: Player, action: any, playerId: string, playerIndex: number): ActionResult {
    if (!(newState.drawnCard && action.handIndex !== undefined)) return { newState };
    if (newState.jokerRevealed || isSealed(newState, player.hand[action.handIndex]?.id)) return { newState };
    newState.forcedReplace = false;
    const oldCard = player.hand[action.handIndex];
    player.hand[action.handIndex] = newState.drawnCard;
    // Bot lembra da carta que pôs na mão (knownCards é a memória dele); pessoas precisam lembrar sozinhas
    if (player.isBot) player.knownCards[action.handIndex.toString()] = true;
    if (oldCard) {
      newState.discardPile.push(oldCard);
      newState.logs.push(`${newState.players[playerIndex].name} substituiu a carta ${action.handIndex + 1} da mão`);
    }
    newState.drawnCard = null;
    newState.drawnFromDiscard = false;
    newState.turnPhase = "draw";
    this.advanceTurn(newState);
    return { newState };
  }

  private static applyDrawnAbility(newState: GameState, action: any, playerId: string, playerIndex: number): ActionResult {
    if (!newState.drawnCard || newState.drawnFromDiscard || newState.forcedReplace) return { newState };
    // Poder desligado nas regras da sala: a carta vale só os pontos
    if (!powerEnabled(newState, newState.drawnCard.rank)) return { newState };
    // Só quem está na vez usa a carta comprada
    if (newState.currentPlayerIndex !== playerIndex) return { newState };
    const abilityRank = newState.drawnCard.rank;
    if (abilityRank === "J") return this.useJack(newState, playerId, playerIndex);
    if (abilityRank === "Joker") return this.useJoker(newState, action, playerId, playerIndex);
    if (abilityTouchesSealedCard(newState, abilityRank, playerId, action)) return { newState };
    const abilityResult = this.handleAbility(
      newState,
      abilityRank,
      playerId,
      action.targetPlayerId,
      action.targetCardIndex,
      action.targetCardIndex2,
      action.targetPlayerId2,
      action.targetCardIndex3,
    );
    if (!abilityResult.success) return { newState };
    rememberAbilityReveal(newState, playerId, abilityRank, action.targetPlayerId, action.targetCardIndex);
    this.logAbility(newState, playerIndex, abilityRank, action.targetPlayerId, abilityResult.swapInfo);
    newState.discardPile.push(newState.drawnCard);
    newState.drawnCard = null;
    newState.drawnFromDiscard = false;
    newState.turnPhase = "draw";
    this.advanceTurn(newState);
    return this.abilityActionResult(newState, playerId, action, abilityResult);
  }

  /** Valete: vai para o descarte e a nova carta precisa substituir uma da mão. */
  private static useJack(newState: GameState, playerId: string, playerIndex: number): ActionResult {
    const jack = newState.drawnCard!;
    const next = drawForPower(newState, stateRandom(newState, "jack"));
    newState.discardPile.push(jack);
    newState.logs.push(`${newState.players[playerIndex].name} usou o Valete e comprou mais uma carta`);
    newState.drawnCard = next;
    if (next) {
      newState.forcedReplace = true;
      return { newState };
    }
    newState.turnPhase = "draw";
    this.advanceTurn(newState);
    return { newState };
  }

  /** Coringa em duas etapas: revela primeiro para o jogador decidir a troca vendo as cartas. */
  private static useJoker(newState: GameState, action: any, playerId: string, playerIndex: number): ActionResult {
    const actor = newState.players[playerIndex].name;
    if (!newState.jokerRevealed) {
      newState.jokerRevealed = true;
      newState.logs.push(`${actor} usou o Coringa para ver as cartas de todos`);
      return {
        newState,
        privateReveal: {
          playerId,
          reveals: revealCards(newState, newState.players.map((p) => p.id)),
          durationMs: JOKER_REVEAL_MS,
        },
      };
    }
    const target = newState.players.find((p) => p.id === action.targetPlayerId);
    const traded = applyForcedTrade(newState, playerId, action.targetPlayerId, action.targetCardIndex, stateRandom(newState, "joker"));
    if (!traded) return { newState };
    newState.logs.push(`${actor} forçou ${target?.name} a trocar uma carta`);
    newState.discardPile.push(newState.drawnCard!);
    newState.drawnCard = null;
    newState.jokerRevealed = false;
    newState.turnPhase = "draw";
    this.advanceTurn(newState);
    return { newState };
  }

  private static logAbility(
    newState: GameState,
    playerIndex: number,
    abilityRank: string,
    targetPlayerId: string | undefined,
    swapInfo?: { player1CardIndex: number; player1Name: string; player2CardIndex: number; player2Name: string },
  ) {
    const actor = newState.players[playerIndex].name;
    if (swapInfo) {
      newState.logs.push(`${actor} trocou a carta ${swapInfo.player1CardIndex} de ${swapInfo.player1Name} com a carta ${swapInfo.player2CardIndex} de ${swapInfo.player2Name}`);
      return;
    }
    if (abilityRank === "7" || abilityRank === "8") {
      newState.logs.push(`${actor} usou habilidade para ver uma de suas cartas`);
      return;
    }
    const named = newState.players.find((p: Player) => p.id === targetPlayerId)?.name;
    if (abilityRank === "3" || abilityRank === "4") {
      newState.logs.push(`${actor} selou uma carta de ${named}`);
      return;
    }
    if (abilityRank === "Q") {
      newState.logs.push(`${actor} usou a Rainha em ${named}`);
      return;
    }
    if (abilityRank === "K") {
      newState.logs.push(`${actor} usou o Rei para ver as cartas de ${named}`);
      return;
    }
    if (abilityRank === "A" || abilityRank === "2") {
      const targetPlayer = newState.players.find((p: Player) => p.id === targetPlayerId);
      if (targetPlayer) newState.logs.push(`${actor} usou o Vento nas cartas de ${targetPlayer.name}`);
      return;
    }
    if (abilityRank === "5" || abilityRank === "6") {
      const targetPlayer = newState.players.find((p: Player) => p.id === targetPlayerId);
      if (targetPlayer) newState.logs.push(`${actor} usou habilidade para ver uma carta de ${targetPlayer.name}`);
    }
  }

  private static abilityActionResult(
    newState: GameState,
    playerId: string,
    action: any,
    abilityResult: {
      message: string;
      privateInfo?: { card: Card; playerName: string };
      swapInfo?: { player1Name: string; player1CardIndex: number; player2Name: string; player2CardIndex: number };
      reveal?: CardReveal[];
    },
  ): ActionResult {
    if (abilityResult.reveal) {
      return { newState, privateReveal: { playerId, reveals: abilityResult.reveal, durationMs: KING_REVEAL_MS } };
    }
    if (abilityResult.privateInfo) {
      return {
        newState,
        privateMessage: {
          playerId,
          message: abilityResult.message,
          card: abilityResult.privateInfo.card,
          playerName: abilityResult.privateInfo.playerName,
          targetPlayerId: action.targetPlayerId,
          targetCardIndex: action.targetCardIndex,
        },
        swapInfo: abilityResult.swapInfo ? this.swapIds(newState, abilityResult.swapInfo) : undefined,
      };
    }
    if (abilityResult.swapInfo) return { newState, swapInfo: this.swapIds(newState, abilityResult.swapInfo) };
    return { newState };
  }

  private static swapIds(
    newState: GameState,
    swapInfo: { player1Name: string; player1CardIndex: number; player2Name: string; player2CardIndex: number },
  ) {
    const player1 = newState.players.find((p: Player) => p.name === swapInfo.player1Name);
    const player2 = newState.players.find((p: Player) => p.name === swapInfo.player2Name);
    return {
      player1Id: player1?.id || "",
      player1Name: swapInfo.player1Name,
      player1CardIndex: swapInfo.player1CardIndex,
      player2Id: player2?.id || "",
      player2Name: swapInfo.player2Name,
      player2CardIndex: swapInfo.player2CardIndex,
    };
  }

  private static freeDiscard(newState: GameState, player: Player, action: any, playerIndex: number): ActionResult {
    const verdict = judgeFreeDiscard(newState, playerIndex, action.cardIndex);
    if (verdict === "ignored") return { newState };
    if (verdict === "wrong") return this.punishWrongDiscard(newState, player, playerIndex);
    const [card] = player.hand.splice(action.cardIndex, 1);
    newState.discardPile.push(card);
    this.reindexKnownCards(player, action.cardIndex);
    newState.logs.push(`${player.name} descartou a carta ${card.rank} de ${card.suit}`);
    return { newState };
  }

  private static declareFinish(newState: GameState, playerId: string, playerIndex: number): ActionResult {
    if (newState.isFinalRound) return { newState };
    if (newState.round < 5) {
      newState.logs.push(`${newState.players[playerIndex].name} cannot declare finish yet. Need at least 5 rounds.`);
      return { newState };
    }
    const finalRounds = finalRoundsOf(newState);
    newState.finalRoundDeclarerId = playerId;
    newState.isFinalRound = true;
    newState.finalRoundsLeft = finalRounds;
    newState.declaredRound = newState.round;
    newState.turnPhase = "draw";
    newState.logs.push(`${newState.players[playerIndex].name} declarou CUNOKU! Faltam ${finalRounds} rodadas.`);
    return { newState };
  }

  private static punishWrongDiscard(newState: GameState, player: Player, playerIndex: number): ActionResult {
    if (player.hand.length >= HAND_LIMIT) {
      newState.logs.push(`${player.name} tentou descartar carta errada! Perde a vez (tem ${HAND_LIMIT} cartas).`);
      if (newState.currentPlayerIndex === playerIndex) this.advanceTurn(newState);
      else skipNextTurn(newState, player.id);
      return { newState };
    }
    const drawn = this.drawPenaltyCards(newState, player);
    if (drawn.ended) return { newState };
    newState.logs.push(`${player.name} tentou descartar carta errada! Compra ${drawn.count} carta${drawn.count > 1 ? "s" : ""}.`);
    return { newState };
  }

  private static drawPenaltyCards(newState: GameState, player: Player): { ended: boolean; count: number } {
    let cardsDrawn = 0;
    for (let i = 0; i < 2; i++) {
      if (newState.deck.length === 0) {
        if (newState.discardPile.length <= 1) {
          this.finishBecauseDeckEmpty(newState, "Baralho acabou durante punição! Jogo finalizado.");
          return { ended: true, count: cardsDrawn };
        }
        const topDiscardCard = newState.discardPile.pop();
        newState.deck = newState.discardPile.map(withFreshId);
        newState.discardPile = topDiscardCard ? [topDiscardCard] : [];
        shuffleInPlace(newState.deck, stateRandom(newState, `penalty${i}`));
      }
      const penaltyCard = newState.deck.pop();
      if (!penaltyCard) {
        this.finishBecauseDeckEmpty(newState, "Baralho acabou durante punição! Jogo finalizado.");
        return { ended: true, count: cardsDrawn };
      }
      player.hand.push(penaltyCard);
      cardsDrawn++;
    }
    return { ended: false, count: cardsDrawn };
  }

  static calculateFinalScores(state: GameState): void {
    // Revela todas as cartas
    state.players.forEach(player => {
      // Marca todas as cartas como conhecidas para revelação
      player.hand.forEach((_, index) => {
        player.knownCards[index.toString()] = true;
      });
      
      // Calcula pontuação total
      player.score = player.hand.reduce((sum, card) => sum + card.value, 0);
    });
    
    // Vencedor: menor pontuação (em equipes, a dupla de menor soma)
    decideWinner(state);
    settleTournament(state);
    const sortedPlayers = state.players.filter((p) => p.id === state.winnerId);
    
    state.logs.push(`Game finished! Winner: ${sortedPlayers[0].name} with ${sortedPlayers[0].score} points`);
  }
}
