import type { Card, GameState, Player } from "./schema";
import { randomFloat, shuffleInPlace } from "./secureRandom";

/** Regras dos poderes compartilhadas entre o servidor e a partida offline. */
export const HAND_LIMIT = 6;
/** Espiar a própria carta (7 ou 8) ou a de um oponente: a face fica à mostra por 20 s. */
export const PEEK_REVEAL_MS = 20_000;
export const KING_REVEAL_MS = 20_000;
export const JOKER_REVEAL_MS = 40_000;

export type CardReveal = { playerId: string; cards: Card[] };

export function isSealed(state: GameState, cardId: string | undefined): boolean {
  return !!cardId && !!state.sealedCards?.some((s) => s.cardId === cardId);
}

/** Rodadas completas que a partida ainda dura depois de um jogador declarar Cunoku. */
export const FINAL_ROUNDS = 3;

/** Conta as voltas depois do Cunoku; devolve true quando a passagem de turno encerra a partida. */
export function finalRoundsEnded(state: GameState, nextPlayerIndex: number): boolean {
  if (!state.isFinalRound || state.players[nextPlayerIndex]?.id !== state.finalRoundDeclarerId) return false;
  state.finalRoundsLeft = (state.finalRoundsLeft ?? FINAL_ROUNDS) - 1;
  return state.finalRoundsLeft <= 0;
}

/** Passa a vez, pulando quem ficou devendo uma; devolve false quando a passagem encerra a partida. */
export function moveToNextPlayer(state: GameState): boolean {
  do {
    const next = (state.currentPlayerIndex + 1) % state.players.length;
    if (next === 0) state.round++;
    if (finalRoundsEnded(state, next)) return false;
    state.currentPlayerIndex = next;
    expireSeals(state);
  } while (consumeSkippedTurn(state));
  return true;
}

function consumeSkippedTurn(state: GameState): boolean {
  const current = state.players[state.currentPlayerIndex];
  if (!current || !state.skipNextTurnIds?.includes(current.id)) return false;
  state.skipNextTurnIds = state.skipNextTurnIds.filter((id) => id !== current.id);
  state.logs.push(`${current.name} perdeu a vez por errar o descarte`);
  return true;
}

export type FreeDiscardVerdict = "ignored" | "match" | "wrong";

/**
 * O descarte é uma ação livre: vale a qualquer momento, inclusive fora da vez. A única exceção é
 * o próprio turno depois de comprar, quando a mão ainda vai receber a carta comprada.
 */
export function judgeFreeDiscard(state: GameState, playerIndex: number, cardIndex: unknown): FreeDiscardVerdict {
  if (state.winnerId || state.turnPhase === "finished" || state.turnPhase === "waiting") return "ignored";
  if (state.currentPlayerIndex === playerIndex && state.turnPhase !== "draw") return "ignored";
  const card = typeof cardIndex === "number" ? state.players[playerIndex]?.hand[cardIndex] : undefined;
  const top = state.discardPile.at(-1);
  if (!card || !top || isSealed(state, card.id)) return "ignored";
  return card.rank === top.rank ? "match" : "wrong";
}

/**
 * Bots também descartam fora da vez, mas só a carta que sabem ser igual ao topo: não blefam.
 * Uma carta descartada pode puxar outra de mesmo valor, então repete até ninguém mais reagir.
 */
export function applyBotReactions(
  state: GameState,
  discard: (state: GameState, botId: string, cardIndex: number) => GameState,
  reacts: (botId: string) => boolean,
): GameState {
  let current = state;
  for (let guard = 0; guard < current.players.length * HAND_LIMIT; guard++) {
    let moved = false;
    for (let i = 0; i < current.players.length && !moved; i++) {
      const bot = current.players[i]!;
      if (!bot.isBot || !reacts(bot.id)) continue;
      const index = bot.hand.findIndex((_, k) => bot.knownCards[String(k)] && judgeFreeDiscard(current, i, k) === "match");
      if (index < 0) continue;
      current = discard(current, bot.id, index);
      moved = true;
    }
    if (!moved) break;
  }
  return current;
}

/** Erro fora da vez com a mão cheia: não há vez para perder agora, então perde a próxima. */
export function skipNextTurn(state: GameState, playerId: string): void {
  if (state.skipNextTurnIds?.includes(playerId)) return;
  state.skipNextTurnIds = [...(state.skipNextTurnIds ?? []), playerId];
}

const TARGET_SLOTS = [
  ["targetPlayerId", "targetCardIndex", "targetCardId"],
  ["targetPlayerId2", "targetCardIndex3", "targetCardId2"],
] as const;

/**
 * Um descarte fora da vez muda as posições da mão enquanto alguém escolhe o alvo do poder.
 * Com o id da carta, o poder acha a carta onde ela estiver; se ela saiu da mão, o poder não acontece.
 */
export function resolveAbilityTargets<T extends object>(state: GameState, action: T): T | null {
  const next = { ...action } as Record<string, unknown>;
  for (const [playerKey, indexKey, idKey] of TARGET_SLOTS) {
    const cardId = next[idKey];
    if (typeof cardId !== "string") continue;
    const hand = state.players.find((p) => p.id === next[playerKey])?.hand;
    const index = hand?.findIndex((c) => c.id === cardId) ?? -1;
    if (index < 0) return null;
    next[indexKey] = index;
  }
  return next as T;
}

/** Registra a troca já feita: a carta em cada posição é a que veio do outro jogador. */
export function recordSwap(state: GameState, player1: Player, index1: number, player2: Player, index2: number): void {
  state.lastSwap = {
    count: (state.lastSwap?.count ?? 0) + 1,
    player1Id: player1.id,
    player1CardIndex: index1,
    player1CardId: player1.hand[index1].id,
    player2Id: player2.id,
    player2CardIndex: index2,
    player2CardId: player2.hand[index2].id,
  };
}

/** Id novo, sem relação com o antigo: cartas mascaradas mantêm o id e ele não pode ligar uma carta à sua face. */
export function withFreshId(card: Card): Card {
  const id = Array.from({ length: 4 }, () => Math.floor(randomFloat() * 0x1_0000_0000).toString(16).padStart(8, "0")).join("");
  return { ...card, id };
}

/** O selo vale uma rodada: termina quando chega de novo a vez de quem selou. */
export function expireSeals(state: GameState): void {
  const current = state.players[state.currentPlayerIndex]?.id;
  if (!state.sealedCards?.length) return;
  state.sealedCards = state.sealedCards.filter((s) => s.sealerId !== current);
}

/** Cartas da mão que podem receber a carta comprada. */
export function replaceableIndexes(state: GameState, player: Player): number[] {
  return player.hand.flatMap((card, i) => (isSealed(state, card.id) ? [] : [i]));
}

/** Compra para um poder: recicla o descarte se preciso e devolve null se não houver carta. */
export function drawForPower(state: GameState, random: () => number): Card | null {
  if (state.deck.length === 0) {
    if (state.discardPile.length <= 1) return null;
    const top = state.discardPile.pop();
    state.deck = state.discardPile.map(withFreshId);
    state.discardPile = top ? [top] : [];
    shuffleInPlace(state.deck, random);
  }
  return state.deck.pop() ?? null;
}

function giveCards(state: GameState, player: Player, count: number, random: () => number): void {
  for (let i = 0; i < count && player.hand.length < HAND_LIMIT; i++) {
    const card = drawForPower(state, random);
    if (!card) return;
    player.hand.push(card);
  }
}

/** Rainha: o alvo compra 2 cartas e quem usou compra 1, sempre respeitando o limite da mão. */
export function applyQueen(state: GameState, source: Player, target: Player, random: () => number): void {
  giveCards(state, target, 2, random);
  giveCards(state, source, 1, random);
}

/** 3 e 4: sela uma carta de qualquer jogador; devolve false se a escolha for inválida. */
export function applySeal(state: GameState, sealerId: string, targetId: string | undefined, cardIndex: number | undefined): boolean {
  const target = state.players.find((p) => p.id === targetId);
  const card = cardIndex === undefined ? undefined : target?.hand[cardIndex];
  if (!card || isSealed(state, card.id)) return false;
  state.sealedCards = [...(state.sealedCards ?? []), { cardId: card.id, sealerId }];
  return true;
}

/** Faces que um poder de revelação mostra: carta selada continua virada. */
export function revealCards(state: GameState, playerIds: string[]): CardReveal[] {
  return state.players
    .filter((p) => playerIds.includes(p.id))
    .map((p) => ({ playerId: p.id, cards: p.hand.filter((c) => !isSealed(state, c.id)) }));
}

/** Coringa: troca a carta escolhida do alvo por uma do baralho; a antiga vai para o descarte. */
export function applyForcedTrade(
  state: GameState,
  sourceId: string,
  targetId: string | undefined,
  cardIndex: number | undefined,
  random: () => number,
): boolean {
  const target = state.players.find((p) => p.id === targetId);
  if (!target || target.id === sourceId || cardIndex === undefined) return false;
  const old = target.hand[cardIndex];
  if (!old || isSealed(state, old.id)) return false;
  const card = drawForPower(state, random);
  if (!card) return false;
  target.hand[cardIndex] = card;
  state.discardPile.push(old);
  delete target.knownCards[cardIndex.toString()];
  return true;
}

/** Vento: embaralha a mão com ids novos, e o selo acompanha a carta selada. */
export function applyWind(state: GameState, sourceId: string, target: Player, random: () => number): void {
  target.hand = target.hand.map((card) => {
    const fresh = withFreshId(card);
    state.sealedCards = state.sealedCards?.map((s) => (s.cardId === card.id ? { ...s, cardId: fresh.id } : s));
    return fresh;
  });
  shuffleInPlace(target.hand, random);
  target.knownCards = {};
  state.lastWind = { count: (state.lastWind?.count ?? 0) + 1, byId: sourceId, targetId: target.id };
}

type TargetFields = {
  targetPlayerId?: string;
  targetCardIndex?: number;
  targetCardIndex2?: number;
  targetPlayerId2?: string;
  targetCardIndex3?: number;
};

/** Espiar e trocar não alcançam carta selada. */
export function abilityTouchesSealedCard(state: GameState, rank: string, sourceId: string, action: TargetFields): boolean {
  const cardAt = (playerId: string | undefined, index: number | undefined) =>
    index === undefined ? undefined : state.players.find((p) => p.id === playerId)?.hand[index];
  const touched: (Card | undefined)[] = [];
  if (["5", "6", "7", "8"].includes(rank)) {
    touched.push(cardAt(action.targetPlayerId, action.targetCardIndex));
  } else if (rank === "9" || rank === "10") {
    touched.push(
      action.targetPlayerId2
        ? cardAt(action.targetPlayerId, action.targetCardIndex)
        : cardAt(sourceId, action.targetCardIndex),
      action.targetPlayerId2
        ? cardAt(action.targetPlayerId2, action.targetCardIndex3)
        : cardAt(action.targetPlayerId, action.targetCardIndex2),
    );
  }
  return touched.some((card) => isSealed(state, card?.id));
}
