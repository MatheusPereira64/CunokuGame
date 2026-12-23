import { GameState, GameAction, Player } from "@shared/schema";
import { finalRoundsOf, powerEnabled, settleTournament } from "@shared/roomRules";
import { decideWinner } from "@shared/teams";
import { rememberAbilityReveal } from "@shared/botMemory";
import { BotPlayer } from "@/utils/botPlayer";
import { shuffleInPlace } from "@shared/secureRandom";
import { stateRandom } from "@shared/seededRandom";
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
  recordSwap,
  replaceableIndexes,
} from "@shared/cardPowers";

/**
 * Processa uma ação do jogador no jogo offline
 */
export function processOfflineAction(
  gameState: GameState,
  action: GameAction,
  playerId: string
): GameState {
  const newState = { ...gameState };
  const playerIndex = newState.players.findIndex(p => p.id === playerId);
  if (playerIndex === -1) return gameState;

  const player = newState.players[playerIndex];
  switch (action.type) {
    case "draw_deck":
      return drawFromDeck(newState, player);
    case "discard_drawn":
      return discardDrawn(newState, player, playerId);
    case "replace_card":
      return replaceDrawn(newState, player, action.handIndex, playerId);
    case "use_ability": {
      const resolved = resolveAbilityTargets(newState, action);
      return resolved ? useDrawnAbility(newState, player, resolved, playerId) : newState;
    }
    case "matched_discard":
    case "discard_from_hand":
      return freeDiscard(newState, player, action.cardIndex);
    case "declare_finish":
      return declareFinish(newState, player, playerId);
    default:
      return newState;
  }
}

function finishDeck(newState: GameState, message: string): GameState {
  newState.turnPhase = "finished";
  calculateFinalScores(newState);
  newState.logs.push(message);
  return newState;
}

function recycleDeck(newState: GameState): boolean {
  if (newState.discardPile.length <= 1) return false;
  const topDiscard = newState.discardPile.pop();
  newState.deck = [...newState.discardPile];
  newState.discardPile = topDiscard ? [topDiscard] : [];
  shuffleInPlace(newState.deck, stateRandom(newState, "reshuffle"));
  return true;
}

// Mesmas frases do servidor (server/game.ts): os avisos da mesa leem o log igual online e offline
function drawFromDeck(newState: GameState, player: Player): GameState {
  if (newState.deck.length === 0) {
    if (!recycleDeck(newState)) return finishDeck(newState, "Baralho acabou! Jogo finalizado.");
    newState.logs.push("Baralho reciclado e embaralhado");
  }
  const drawnCard = newState.deck.pop();
  if (!drawnCard) return finishDeck(newState, "Baralho acabou! Jogo finalizado.");
  newState.drawnCard = drawnCard;
  newState.drawnFromDiscard = false;
  newState.turnPhase = "action";
  newState.logs.push(`${player.name} comprou uma carta do baralho`);
  return newState;
}

function advanceTurn(newState: GameState) {
  if (moveToNextPlayer(newState)) return;
  newState.turnPhase = "finished";
  calculateFinalScores(newState);
}

function discardDrawn(newState: GameState, player: Player, playerId: string): GameState {
  if (!newState.drawnCard) return newState;
  if (newState.forcedReplace && replaceableIndexes(newState, player).length > 0) return newState;
  const discardedCard = newState.drawnCard;
  newState.discardPile.push(discardedCard);
  newState.drawnCard = null;
  newState.drawnFromDiscard = false;
  newState.forcedReplace = false;
  newState.jokerRevealed = false;
  newState.turnPhase = "draw";
  newState.logs.push(`${player.name} descartou a carta ${discardedCard.rank} de ${discardedCard.suit}`);
  advanceTurn(newState);
  return newState;
}

function replaceDrawn(newState: GameState, player: Player, handIndex: number | undefined, playerId: string): GameState {
  if (!(newState.drawnCard && handIndex !== undefined)) return newState;
  if (newState.jokerRevealed || isSealed(newState, player.hand[handIndex]?.id)) return newState;
  newState.forcedReplace = false;
  const oldCard = player.hand[handIndex];
  player.hand[handIndex] = newState.drawnCard;
  rememberPlacedCard(player, handIndex);
  if (oldCard) {
    newState.discardPile.push(oldCard);
    newState.logs.push(`${player.name} substituiu a carta ${handIndex + 1} da mão`);
  }
  newState.drawnCard = null;
  newState.drawnFromDiscard = false;
  newState.turnPhase = "draw";
  advanceTurn(newState);
  return newState;
}

type AbilityAction = Extract<GameAction, { type: "use_ability" }>;

/** Habilidades que só miram uma pessoa (selar, Rainha, Rei). false = alvo inválido, a jogada não acontece. */
function applyPlayerTargetAbility(newState: GameState, player: Player, action: AbilityAction, playerId: string, rank: string): boolean {
  const target = newState.players.find((p) => p.id === action.targetPlayerId);
  if (rank === "3" || rank === "4") {
    if (!applySeal(newState, playerId, action.targetPlayerId, action.targetCardIndex)) return false;
    newState.logs.push(`${player.name} selou uma carta de ${target?.name}`);
  }
  if (rank === "Q") {
    if (!target || target.id === playerId) return false;
    applyQueen(newState, player, target, stateRandom(newState, "queen"));
    newState.logs.push(`${player.name} usou a Rainha em ${target.name}`);
  }
  if (rank === "K") {
    if (!target) return false;
    newState.logs.push(`${player.name} usou o Rei para ver as cartas de ${target.name}`);
  }
  return true;
}

/** Espiar (5 a 8), trocar (9 e 10) e o vento (A e 2): não cancelam a jogada. */
function applyCardAbility(newState: GameState, player: Player, action: AbilityAction, playerId: string, rank: string): void {
  if (rank === "7" || rank === "8") {
    peekOwnCard(player, action, playerId);
    newState.logs.push(`${player.name} usou habilidade para ver uma de suas cartas`);
  }
  if (rank === "5" || rank === "6") {
    peekOpponentCard(newState, action, playerId);
    const target = newState.players.find((p) => p.id === action.targetPlayerId);
    if (target && target.id !== playerId) newState.logs.push(`${player.name} usou habilidade para ver uma carta de ${target.name}`);
  }
  if (rank === "9" || rank === "10") swapCards(newState, player, action, playerId);
  if (rank === "A" || rank === "2") windOnOpponent(newState, player, action, playerId);
}

function useDrawnAbility(newState: GameState, player: Player, action: AbilityAction, playerId: string): GameState {
  if (!newState.drawnCard || newState.drawnFromDiscard || newState.forcedReplace) return newState;
  // Poder desligado nas regras: a carta vale só os pontos
  if (!powerEnabled(newState, newState.drawnCard.rank)) return newState;
  const rank = newState.drawnCard.rank;
  if (rank === "J") return useJack(newState, player, playerId);
  if (rank === "Joker") return useJoker(newState, player, action, playerId);
  if (abilityTouchesSealedCard(newState, rank, playerId, action)) return newState;
  if (!applyPlayerTargetAbility(newState, player, action, playerId, rank)) return newState;
  rememberAbilityReveal(newState, playerId, rank, action.targetPlayerId, action.targetCardIndex);
  applyCardAbility(newState, player, action, playerId, rank);
  newState.discardPile.push(newState.drawnCard);
  newState.drawnCard = null;
  newState.drawnFromDiscard = false;
  newState.turnPhase = "draw";
  advanceTurn(newState);
  return newState;
}

/** Valete: vai para o descarte e a nova carta precisa substituir uma da mão. */
function useJack(newState: GameState, player: Player, playerId: string): GameState {
  const jack = newState.drawnCard!;
  const next = drawForPower(newState, stateRandom(newState, "jack"));
  newState.discardPile.push(jack);
  newState.logs.push(`${player.name} usou o Valete e comprou mais uma carta`);
  newState.drawnCard = next;
  if (next) {
    newState.forcedReplace = true;
    return newState;
  }
  newState.turnPhase = "draw";
  advanceTurn(newState);
  return newState;
}

/** Coringa em duas etapas: revela primeiro; a tela mostra as faces a partir do estado local. */
function useJoker(newState: GameState, player: Player, action: AbilityAction, playerId: string): GameState {
  if (!newState.jokerRevealed) {
    newState.jokerRevealed = true;
    newState.logs.push(`${player.name} usou o Coringa para ver as cartas de todos`);
    return newState;
  }
  if (!applyForcedTrade(newState, playerId, action.targetPlayerId, action.targetCardIndex, stateRandom(newState, "joker"))) return newState;
  const target = newState.players.find((p) => p.id === action.targetPlayerId);
  newState.logs.push(`${player.name} forçou ${target?.name} a trocar uma carta`);
  newState.discardPile.push(newState.drawnCard!);
  newState.drawnCard = null;
  newState.jokerRevealed = false;
  newState.turnPhase = "draw";
  advanceTurn(newState);
  return newState;
}

function peekOwnCard(player: Player, action: AbilityAction, playerId: string) {
  if (action.targetCardIndex === undefined || action.targetPlayerId !== playerId) return;
  const cardIdx = action.targetCardIndex;
  if (cardIdx < 0 || cardIdx >= player.hand.length) return;
  player.knownCards[cardIdx.toString()] = true;
}

function peekOpponentCard(newState: GameState, action: AbilityAction, playerId: string) {
  if (!action.targetPlayerId || action.targetPlayerId === playerId || action.targetCardIndex === undefined) return;
  const targetPlayer = newState.players.find(p => p.id === action.targetPlayerId);
  if (!targetPlayer) return;
  const cardIdx = action.targetCardIndex;
  if (cardIdx < 0 || cardIdx >= targetPlayer.hand.length) return;
}

function swapCards(newState: GameState, player: Player, action: AbilityAction, playerId: string) {
  const first = action.targetPlayerId2 ? newState.players.find(p => p.id === action.targetPlayerId) : player;
  const second = newState.players.find(p => p.id === (action.targetPlayerId2 ?? action.targetPlayerId));
  if (!first || !second || first.id === second.id) return;
  const random = stateRandom(newState, "swap");
  const firstIndex = action.targetCardIndex ?? Math.floor(random() * first.hand.length);
  const secondIndex = (action.targetPlayerId2 ? action.targetCardIndex3 : action.targetCardIndex2) ?? Math.floor(random() * second.hand.length);
  if (!cardInHand(first, firstIndex) || !cardInHand(second, secondIndex)) return;
  const firstCard = first.hand[firstIndex];
  first.hand[firstIndex] = second.hand[secondIndex];
  second.hand[secondIndex] = firstCard;
  delete first.knownCards[firstIndex.toString()];
  delete second.knownCards[secondIndex.toString()];
  recordSwap(newState, first, firstIndex, second, secondIndex);
  newState.logs.push(`${player.name} trocou a carta ${firstIndex + 1} de ${first.name} com a carta ${secondIndex + 1} de ${second.name}`);
}

function windOnOpponent(newState: GameState, player: Player, action: AbilityAction, playerId: string) {
  if (!action.targetPlayerId || action.targetPlayerId === playerId) return;
  const target = newState.players.find(p => p.id === action.targetPlayerId);
  if (!target) return;
  applyWind(newState, playerId, target, stateRandom(newState, "wind"));
  newState.logs.push(`${player.name} usou o Vento nas cartas de ${target.name}`);
}

function cardInHand(player: Player, index: number) {
  return index >= 0 && index < player.hand.length;
}

function reindexKnownCards(player: Player, removedIndex: number) {
  delete player.knownCards[removedIndex.toString()];
  const newKnownCards: Record<string, boolean> = {};
  Object.keys(player.knownCards).forEach((key) => {
    const idx = Number.parseInt(key);
    if (idx < removedIndex) newKnownCards[key] = true;
    else if (idx > removedIndex) newKnownCards[(idx - 1).toString()] = true;
  });
  player.knownCards = newKnownCards;
}

function freeDiscard(newState: GameState, player: Player, cardIndex: number | undefined): GameState {
  const verdict = judgeFreeDiscard(newState, newState.players.indexOf(player), cardIndex);
  if (verdict === "ignored") return newState;
  if (verdict === "wrong") return punishWrongDiscard(newState, player);
  const index = cardIndex as number;
  const [card] = player.hand.splice(index, 1);
  newState.discardPile.push(card);
  reindexKnownCards(player, index);
  newState.logs.push(`${player.name} descartou a carta ${card.rank} de ${card.suit}`);
  return newState;
}

function declareFinish(newState: GameState, player: Player, playerId: string): GameState {
  if (newState.isFinalRound) return newState;
  if (newState.round < 5) {
    newState.logs.push(`${player.name} cannot declare finish yet. Need at least 5 rounds.`);
    return newState;
  }
  newState.finalRoundDeclarerId = playerId;
  newState.isFinalRound = true;
  newState.finalRoundsLeft = finalRoundsOf(newState);
  newState.declaredRound = newState.round;
  newState.turnPhase = "draw";
  newState.logs.push(`${player.name} declarou CUNOKU! Faltam ${finalRoundsOf(newState)} rodadas.`);
  return newState;
}

function punishWrongDiscard(newState: GameState, player: Player): GameState {
  if (player.hand.length >= HAND_LIMIT) {
    newState.logs.push(`${player.name} tentou descartar carta errada! Perde a vez (tem ${HAND_LIMIT} cartas).`);
    if (newState.players[newState.currentPlayerIndex] === player) advanceTurn(newState);
    else skipNextTurn(newState, player.id);
    return newState;
  }
  const cardsDrawn = drawPenaltyCards(newState, player);
  if (cardsDrawn == null) return newState;
  newState.logs.push(`${player.name} tentou descartar carta errada! Compra ${cardsDrawn} carta${cardsDrawn > 1 ? "s" : ""}.`);
  return newState;
}

function drawPenaltyCards(newState: GameState, player: Player): number | null {
  let cardsDrawn = 0;
  for (let i = 0; i < 2; i++) {
    if (newState.deck.length === 0) {
      if (!recycleDeck(newState)) {
        finishDeck(newState, "Baralho acabou durante punição! Jogo finalizado.");
        return null;
      }
    }
    const penaltyCard = newState.deck.pop();
    if (!penaltyCard) {
      finishDeck(newState, "Baralho acabou durante punição! Jogo finalizado.");
      return null;
    }
    player.hand.push(penaltyCard);
    cardsDrawn++;
  }
  return cardsDrawn;
}

/**
 * Calcula pontuações finais e determina vencedor
 */
function calculateFinalScores(state: GameState): void {
  state.players.forEach(player => {
    player.hand.forEach((_, index) => {
      player.knownCards[index.toString()] = true;
    });
    player.score = player.hand.reduce((sum, card) => sum + card.value, 0);
  });

  // Vencedor: menor pontuação (em equipes, a dupla de menor soma)
  decideWinner(state);
  settleTournament(state);
  const sortedPlayers = state.players.filter((p) => p.id === state.winnerId);
  state.logs.push(`Game finished! Winner: ${sortedPlayers[0].name} with ${sortedPlayers[0].score} points`);
}

/**
 * Processa turno de um bot
 */
export function processBotTurn(
  gameState: GameState,
  botPlayer: BotPlayer,
  playerIndex: number
): GameState {
  const action = botPlayer.decideTurn(gameState, playerIndex);
  return processOfflineAction(gameState, action, gameState.players[playerIndex].id);
}

/**
 * Bot lembra da carta que ele mesmo pôs na mão (knownCards é a memória dele).
 * Para pessoas a carta volta de costas: lembrar dela faz parte do jogo.
 */
function rememberPlacedCard(player: Player, handIndex: number) {
  if (player.isBot) player.knownCards[handIndex.toString()] = true;
}
