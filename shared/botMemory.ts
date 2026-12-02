import type { GameState } from "./schema";

/**
 * Memória dos bots sobre cartas dos outros: os ids das cartas que viram (espiando com 5/6 ou com o Rei).
 * Guardar pelo id faz a memória acompanhar a carta numa troca, como um jogador atento faria,
 * e se apagar sozinha depois de um Vento, que dá ids novos à mão embaralhada.
 */
export function rememberSeenCards(state: GameState, viewerId: string, cardIds: readonly string[]): void {
  const viewer = state.players.find((p) => p.id === viewerId);
  if (!viewer?.isBot || cardIds.length === 0) return;
  const seen = new Set(state.botSeen?.[viewerId] ?? []);
  for (const id of cardIds) seen.add(id);
  state.botSeen = { ...state.botSeen, [viewerId]: Array.from(seen) };
}

export function hasSeenCard(state: GameState, viewerId: string, cardId: string | undefined): boolean {
  return !!cardId && !!state.botSeen?.[viewerId]?.includes(cardId);
}

/** Cartas de um oponente que o bot já viu, com a posição atual de cada uma. */
export function seenCardsOf(state: GameState, viewerId: string, targetId: string): { index: number; value: number; id: string }[] {
  const target = state.players.find((p) => p.id === targetId);
  if (!target) return [];
  return target.hand.flatMap((card, index) => (hasSeenCard(state, viewerId, card.id) ? [{ index, value: card.value, id: card.id }] : []));
}

/** Espiou uma carta (5/6) ou a mão inteira (Rei): o bot que usou guarda o que viu. */
export function rememberAbilityReveal(state: GameState, sourceId: string, rank: string, targetId?: string, cardIndex?: number): void {
  const target = state.players.find((p) => p.id === targetId);
  if (!target || target.id === sourceId) return;
  if (rank === "K") rememberSeenCards(state, sourceId, target.hand.map((c) => c.id));
  if ((rank === "5" || rank === "6") && cardIndex !== undefined && target.hand[cardIndex]) {
    rememberSeenCards(state, sourceId, [target.hand[cardIndex]!.id]);
  }
}
