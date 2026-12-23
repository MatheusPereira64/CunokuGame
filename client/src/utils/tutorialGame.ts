import type { Card, GameState, Rank } from "@shared/schema";
import { randomUUID } from "@shared/secureRandom";
import { createOfflineGame } from "./localGame";

const VALUES: Partial<Record<Rank, number>> = { K: 0, Q: 12, J: 11 };

function tutorialCard(rank: Rank, suit: Card["suit"]): Card {
  return { id: randomUUID(), suit, rank, value: VALUES[rank] ?? Number.parseInt(rank), isFaceUp: false };
}

/**
 * Partida do tutorial: você contra um bot, com as próximas compras arrumadas para ensinar
 * em ordem: 7 (espiar), Rei (vale 0: trocar) e Dama (12: descartar). Depois segue normal.
 * A sua mão começa alta, então qualquer troca pelo Rei melhora.
 */
export function createTutorialGame(playerName: string): { gameState: GameState; playerId: string } {
  const { gameState, playerId } = createOfflineGame(playerName, 1, "medium");
  // As cartas são arrumadas à mão: a semente não repete esta partida
  delete gameState.seed;
  const me = gameState.players.find((p) => p.id === playerId)!;
  me.hand = [tutorialCard("10", "spades"), tutorialCard("9", "hearts"), tutorialCard("J", "diamonds"), tutorialCard("8", "clubs")];
  // O baralho sai pelo fim: você compra o 7, o bot o 6, você o Rei, o bot o 5, você a Dama
  gameState.deck.push(
    tutorialCard("Q", "hearts"),
    tutorialCard("5", "clubs"),
    tutorialCard("K", "spades"),
    tutorialCard("6", "diamonds"),
    tutorialCard("7", "spades"),
  );
  return { gameState, playerId };
}

/** Passos do tutorial, na ordem. Cada um termina quando o jogador faz o que foi pedido. */
export const TUTORIAL_STEPS = ["draw", "peek", "wait", "drawKing", "replace", "wait2", "drawQueen", "discard", "cunoku"] as const;
export type TutorialStep = (typeof TUTORIAL_STEPS)[number];

function isMyTurn(state: GameState, myId: string): boolean {
  return state.players[state.currentPlayerIndex]?.id === myId && !state.winnerId;
}

/**
 * O passo está feito? Comprar = sua vez com carta na mão; usar/trocar/descartar = a carta comprada saiu.
 * Não exige a jogada "certa": se o jogador fizer outra coisa, o tutorial continua mesmo assim.
 */
function stepDone(step: TutorialStep, state: GameState, myId: string): boolean {
  const holding = isMyTurn(state, myId) && state.turnPhase === "action" && !!state.drawnCard;
  switch (step) {
    case "draw":
    case "drawKing":
    case "drawQueen":
      return holding;
    case "peek":
    case "replace":
    case "discard":
      return !holding;
    case "wait":
    case "wait2":
      return isMyTurn(state, myId) && state.turnPhase === "draw";
    case "cunoku":
      return false;
  }
}

/** Avança quantos passos já estiverem cumpridos (uma jogada pode fechar mais de um). */
export function advanceTutorial(stepIndex: number, state: GameState, myId: string): number {
  let i = stepIndex;
  while (i < TUTORIAL_STEPS.length - 1 && stepDone(TUTORIAL_STEPS[i]!, state, myId)) i++;
  return i;
}
