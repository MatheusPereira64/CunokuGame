import type { Card, GameState, Room } from "./schema";

/** Carta sem face: mantém só o id, que não identifica a carta (ver withNewId em server/game.ts). */
function hiddenCard(id: string): Card {
  return { id, suit: "spades", rank: "A", value: 0, isFaceUp: false, isHidden: true };
}

/**
 * Estado que cada jogador pode ver:
 * - seed nunca sai do servidor
 * - baralho sempre mascarado, inclusive no fim: no desafio diário a ordem vale para todos os jogadores do dia
 * - drawnCard com face só para quem está no turno; os outros recebem o verso
 * - até haver vencedor, a face de uma carta da própria mão só sai enquanto dura a espiada (7/8);
 *   depois disso knownCards diz que ela já foi vista, mas quem precisa lembrar é o jogador
 *   (a habilidade 5/6 entrega a face por private_info)
 */
export function filterGameStateForPlayer(state: GameState, playerId: string, now = Date.now()): GameState {
  const filteredState: GameState = structuredClone(state);
  delete filteredState.seed;
  delete filteredState.botSeen;
  delete filteredState.peekUntil;

  filteredState.deck = filteredState.deck.map((_, i) => hiddenCard(`hidden-deck-${i}`));

  if (filteredState.drawnCard) {
    const currentPlayer = state.players[state.currentPlayerIndex];
    const isCurrentPlayer = currentPlayer?.id === playerId;
    // Os outros sabem que há uma carta na mão de quem joga (e a veem segurada), sem ver a face
    if (!isCurrentPlayer) {
      filteredState.drawnCard = hiddenCard(filteredState.drawnCard.id);
    }
  }

  if (filteredState.winnerId) return filteredState;

  for (const player of filteredState.players) {
    const isMe = player.id === playerId;
    player.hand = player.hand.map((card, i) =>
      isMe && player.knownCards[i.toString()] && (state.peekUntil?.[card.id] ?? 0) > now ? card : hiddenCard(card.id),
    );
    if (!isMe) player.knownCards = {};
  }

  return filteredState;
}

/** Sala para as rotas HTTP, que não identificam o jogador: o estado da partida só sai pelo WebSocket. */
export function toPublicRoom(room: Room): Omit<Room, "gameState"> {
  const { gameState: _gameState, ...publicRoom } = room;
  return publicRoom;
}

/** Quem assiste a partida: não é jogador, então recebe o estado como um estranho à mesa. */
export const SPECTATOR_ID = "";
