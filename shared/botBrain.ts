import type { Card, GameAction, GameState } from "./schema";
import { HAND_LIMIT, isSealed, replaceableIndexes } from "./cardPowers";
import { stateRandom } from "./seededRandom";
import { powerEnabled, type PowerGroup } from "./roomRules";
import { hasSeenCard, seenCardsOf } from "./botMemory";

/** O bot sabe o valor da carta: olhou para ela ou a trouxe de um oponente numa troca. */
export function knowsOwnCard(state: GameState, playerIndex: number, index: number): boolean {
  const player = state.players[playerIndex];
  return !!player.knownCards[index.toString()] || hasSeenCard(state, player.id, player.hand[index]?.id);
}

/**
 * Decisões de jogada dos bots, iguais online (servidor) e offline (cliente).
 * Sem seed na partida, stateRandom usa o RNG seguro, então o offline continua aleatório.
 */
export type BotDifficulty = "easy" | "medium" | "hard";

/** Vento vale a pena contra quem mais conhece a própria mão. */
function pickWindTarget(state: GameState, playerIndex: number): string | null {
  let best: { id: string; known: number } | null = null;
  state.players.forEach((p, i) => {
    if (i === playerIndex) return;
    const known = Object.values(p.knownCards).filter(Boolean).length;
    if (known > 0 && (!best || known > best.known)) best = { id: p.id, known };
  });
  return (best as { id: string; known: number } | null)?.id ?? null;
}

/** Rainha: mira quem tem menos cartas, porque quem chegou ao limite não compra mais. */
function pickQueenTarget(state: GameState, playerIndex: number): string | null {
  const others = state.players.filter((p, i) => i !== playerIndex && p.hand.length < HAND_LIMIT);
  if (others.length === 0) return null;
  return others.reduce((fewest, p) => (p.hand.length < fewest.hand.length ? p : fewest), others[0]).id;
}

/** Valete obriga a substituir: escolhe a pior carta conhecida ou a primeira livre. */
function forcedReplaceAction(state: GameState, playerIndex: number): GameAction {
  const player = state.players[playerIndex];
  const free = replaceableIndexes(state, player);
  if (free.length === 0) return { type: "discard_drawn" };
  const known = free.filter((i) => player.knownCards[i.toString()]);
  const pool = known.length > 0 ? known : free;
  const worst = pool.reduce((a, b) => ((player.hand[b]?.value ?? 0) > (player.hand[a]?.value ?? 0) ? b : a), pool[0]);
  return { type: "replace_card", handIndex: worst };
}

/** Ás e 2 sem carta melhor para trocar: atrapalham a memória de um oponente. */
function windAction(state: GameState, playerIndex: number): GameAction | null {
  const drawnCard = state.drawnCard!;
  if ((drawnCard.rank !== "A" && drawnCard.rank !== "2") || state.drawnFromDiscard) return null;
  const windTarget = pickWindTarget(state, playerIndex);
  return windTarget ? { type: "use_ability", ability: "wind", targetPlayerId: windTarget } : null;
}

function queenAction(state: GameState, playerIndex: number): GameAction | null {
  if (state.drawnCard!.rank !== "Q" || state.drawnFromDiscard) return null;
  const queenTarget = pickQueenTarget(state, playerIndex);
  return queenTarget ? { type: "use_ability", ability: "queen", targetPlayerId: queenTarget } : null;
}

export function decideBotTurn(state: GameState, playerIndex: number, difficulty: BotDifficulty): GameAction {
  if (state.drawnCard && state.turnPhase === "action") {
    const action = decideAction(state, playerIndex, difficulty);
    // Poder desligado nas regras da sala: a carta é decidida só pelos pontos
    if (action.type === "use_ability" && !powerEnabled(state, state.drawnCard.rank)) return plainCardAction(state, playerIndex);
    return action;
  }
  // Só se compra do baralho: a pilha de descarte não é uma fonte de compra
  return { type: "draw_deck" };
}

/** Sem poder: troca a pior carta conhecida se a comprada for menor, ou põe carta baixa numa desconhecida. */
export function plainCardAction(state: GameState, playerIndex: number): GameAction {
  const player = state.players[playerIndex];
  const drawn = state.drawnCard!;
  const free = replaceableIndexes(state, player);
  const known = free.filter((i) => player.knownCards[i.toString()]);
  const worst = known.reduce<number | null>((best, i) => (best === null || player.hand[i]!.value > player.hand[best]!.value ? i : best), null);
  if (worst !== null && player.hand[worst]!.value > drawn.value) return { type: "replace_card", handIndex: worst };
  return lowCardIntoUnknown(state, playerIndex, 3) ?? { type: "discard_drawn" };
}

function decideAction(state: GameState, playerIndex: number, difficulty: BotDifficulty): GameAction {
  if (state.forcedReplace) return forcedReplaceAction(state, playerIndex);
  if (state.jokerRevealed) return { type: "discard_drawn" };
  if (difficulty === "easy") return decideEasyAction(state, playerIndex);
  if (difficulty === "medium") return decideMediumAction(state, playerIndex);
  return decideHardAction(state, playerIndex);
}

/** Fácil: 50% descarta, 50% troca uma carta qualquer. */
function decideEasyAction(state: GameState, playerIndex: number): GameAction {
  const player = state.players[playerIndex];
  const random = stateRandom(state, "action");
  if (random() < 0.5) return { type: "discard_drawn" };
  const free = replaceableIndexes(state, player);
  if (free.length === 0) return { type: "discard_drawn" };
  return { type: "replace_card", handIndex: free[Math.floor(random() * free.length)] };
}

/** Médio: troca a pior carta conhecida se a comprada for menor. */
function decideMediumAction(state: GameState, playerIndex: number): GameAction {
  const drawnCard = state.drawnCard!;
  const player = state.players[playerIndex];
  const knownIndices = Object.entries(player.knownCards)
    .filter(([, known]) => known)
    .map(([idx]) => Number.parseInt(idx))
    .filter((idx) => !isSealed(state, player.hand[idx]?.id));

  if (knownIndices.length > 0) {
    const worstKnownIdx = knownIndices.reduce((worst, idx) => {
      const worstVal = player.hand[worst]?.value ?? 0;
      const currentVal = player.hand[idx]?.value ?? 0;
      return currentVal > worstVal ? idx : worst;
    }, knownIndices[0]);
    if (player.hand[worstKnownIdx]?.value > drawnCard.value) {
      return { type: "replace_card", handIndex: worstKnownIdx };
    }
  }

  return queenAction(state, playerIndex) ?? lowCardOrWind(state, playerIndex, 2) ?? { type: "discard_drawn" };
}

/**
 * Ás e 2 servem para duas coisas: melhorar a própria mão ou atrapalhar um oponente (Vento).
 * Com duas ou mais cartas desconhecidas, melhorar a mão rende mais; com a mão já conhecida,
 * o Vento passa na frente. Sem alvo para o Vento, a carta baixa sempre vai para a mão.
 */
function lowCardOrWind(state: GameState, playerIndex: number, maxValue: number): GameAction | null {
  const player = state.players[playerIndex];
  const unknown = player.hand.filter((_, i) => !player.knownCards[i.toString()]).length;
  if (unknown >= 2) return lowCardIntoUnknown(state, playerIndex, maxValue) ?? windAction(state, playerIndex);
  return windAction(state, playerIndex) ?? lowCardIntoUnknown(state, playerIndex, maxValue);
}

/**
 * Carta baixa comprada vale mais que uma carta desconhecida (que em média vale ~5):
 * troca pela primeira desconhecida. Sem olhar a carta: é a aposta que um jogador faria.
 */
function lowCardIntoUnknown(state: GameState, playerIndex: number, maxValue: number): GameAction | null {
  const drawn = state.drawnCard;
  if (!drawn || drawn.value > maxValue) return null;
  const player = state.players[playerIndex];
  const unknown = replaceableIndexes(state, player).find((i) => !player.knownCards[i.toString()]);
  return unknown === undefined ? null : { type: "replace_card", handIndex: unknown };
}

/** Cartas da própria mão que o bot conhece e que podem sair do lugar. */
function ownKnownCards(state: GameState, playerIndex: number): { idx: number; card: Card }[] {
  return state.players[playerIndex].hand
    .map((card, idx) => ({ idx, card }))
    .filter(({ idx, card }) => knowsOwnCard(state, playerIndex, idx) && !isSealed(state, card.id));
}

/** Valete só compensa com uma carta alta conhecida para trocar. */
function jackAction(state: GameState, playerIndex: number): GameAction | null {
  if (state.drawnCard!.rank !== "J" || state.drawnFromDiscard) return null;
  return ownKnownCards(state, playerIndex).some(({ card }) => card.value >= 8) ? { type: "use_ability", ability: "jack" } : null;
}

/** 7 e 8: espia uma carta própria que ainda não conhece. */
function peekOwnAction(state: GameState, playerIndex: number): GameAction | null {
  const rank = state.drawnCard!.rank;
  if ((rank !== "7" && rank !== "8") || state.drawnFromDiscard) return null;
  const player = state.players[playerIndex];
  const unknown = replaceableIndexes(state, player).find((i) => !player.knownCards[i.toString()]);
  return unknown === undefined ? null : { type: "use_ability", ability: "peek_own", targetPlayerId: player.id, targetCardIndex: unknown };
}

/** 3 e 4: protege com o selo a melhor carta que conhece na própria mão. */
function sealOwnAction(state: GameState, playerIndex: number): GameAction | null {
  const known = ownKnownCards(state, playerIndex).filter(({ card }) => card.value <= 3);
  if (known.length === 0) return null;
  const best = known.reduce((a, b) => (b.card.value < a.card.value ? b : a), known[0]);
  return { type: "use_ability", ability: "seal", targetPlayerId: state.players[playerIndex].id, targetCardIndex: best.idx };
}

/** A jogada com o poder da carta comprada, se houver um alvo que valha a pena (para as personalidades). */
export function powerActionFor(state: GameState, playerIndex: number, group: PowerGroup): GameAction | null {
  switch (group) {
    case "wind":
      return windAction(state, playerIndex);
    case "seal":
      return sealOwnAction(state, playerIndex);
    case "peekOpponent":
      return peekRivalAction(state, playerIndex);
    case "peekOwn":
      return peekOwnAction(state, playerIndex);
    case "swap":
      return smartSwapAction(state, playerIndex, ownKnownCards(state, playerIndex));
    case "jack":
      return jackAction(state, playerIndex);
    case "queen":
      return queenAction(state, playerIndex);
    case "king":
      return kingAction(state, playerIndex);
    default:
      return null;
  }
}

/** Difícil: troca quando ganha bem, usa Rainha/Valete/Vento e espia cartas desconhecidas. */
function decideHardAction(state: GameState, playerIndex: number): GameAction {
  const drawnCard = state.drawnCard!;
  const player = state.players[playerIndex];
  const knownCards = ownKnownCards(state, playerIndex);

  if (knownCards.length > 0) {
    const worstIdx = knownCards.reduce((worst, current) => (current.card.value > worst.card.value ? current : worst), knownCards[0]).idx;
    if (player.hand[worstIdx].value - drawnCard.value > 1) {
      return { type: "replace_card", handIndex: worstIdx };
    }
  }

  const queen = queenAction(state, playerIndex);
  if (queen) return queen;
  const jack = jackAction(state, playerIndex);
  if (jack) return jack;

  const lowOrWind = lowCardOrWind(state, playerIndex, 3);
  if (lowOrWind) return lowOrWind;

  return (
    peekOwnAction(state, playerIndex) ??
    smartSwapAction(state, playerIndex, knownCards) ??
    peekRivalAction(state, playerIndex) ??
    kingAction(state, playerIndex) ?? { type: "discard_drawn" }
  );
}

/** Quanto uma troca precisa render para valer gastar o 9/10. */
const SWAP_MIN_GAIN = 3;

/**
 * 9 e 10: passa a pior carta conhecida para um oponente e pega a carta mais baixa
 * que já viu na mão dele. Só com cartas que o bot de fato conhece dos dois lados.
 */
function smartSwapAction(state: GameState, playerIndex: number, knownCards: { idx: number; card: { value: number } }[]): GameAction | null {
  const drawnCard = state.drawnCard!;
  if ((drawnCard.rank !== "9" && drawnCard.rank !== "10") || state.drawnFromDiscard || knownCards.length === 0) return null;
  const player = state.players[playerIndex];
  const mine = knownCards.reduce((worst, c) => (c.card.value > worst.card.value ? c : worst), knownCards[0]);
  let best: { playerId: string; index: number; value: number } | null = null;
  for (const other of state.players) {
    if (other.id === player.id) continue;
    for (const seen of seenCardsOf(state, player.id, other.id)) {
      if (isSealed(state, seen.id)) continue;
      if (!best || seen.value < best.value) best = { playerId: other.id, index: seen.index, value: seen.value };
    }
  }
  if (!best || mine.card.value - best.value < SWAP_MIN_GAIN) return null;
  return {
    type: "use_ability",
    ability: "swap",
    targetPlayerId: player.id,
    targetCardIndex: mine.idx,
    targetPlayerId2: best.playerId,
    targetCardIndex3: best.index,
  };
}

/** Oponente mais perigoso: o de menor estimativa de pontos pelo que o bot sabe. */
function mostDangerousRival(state: GameState, playerIndex: number): string | null {
  const viewerId = state.players[playerIndex].id;
  let best: { id: string; estimate: number } | null = null;
  state.players.forEach((p, i) => {
    if (i === playerIndex) return;
    const estimate = opponentEstimate(state, viewerId, p.id);
    if (!best || estimate < best.estimate) best = { id: p.id, estimate };
  });
  return (best as { id: string } | null)?.id ?? null;
}

/** 5 e 6: espia uma carta ainda desconhecida do rival mais perigoso. */
function peekRivalAction(state: GameState, playerIndex: number): GameAction | null {
  const drawnCard = state.drawnCard!;
  if ((drawnCard.rank !== "5" && drawnCard.rank !== "6") || state.drawnFromDiscard) return null;
  const viewerId = state.players[playerIndex].id;
  const rivalId = mostDangerousRival(state, playerIndex);
  const rival = state.players.find((p) => p.id === rivalId);
  if (!rival) return null;
  const seen = new Set(seenCardsOf(state, viewerId, rival.id).map((c) => c.index));
  const index = rival.hand.findIndex((card, i) => !seen.has(i) && !isSealed(state, card.id));
  return index < 0 ? null : { type: "use_ability", ability: "peek_opponent", targetPlayerId: rival.id, targetCardIndex: index };
}

/** Rei: vê a mão inteira do oponente de quem menos sabe. */
function kingAction(state: GameState, playerIndex: number): GameAction | null {
  if (state.drawnCard!.rank !== "K" || state.drawnFromDiscard) return null;
  const viewerId = state.players[playerIndex].id;
  let best: { id: string; unseen: number } | null = null;
  state.players.forEach((p, i) => {
    if (i === playerIndex) return;
    const unseen = p.hand.length - seenCardsOf(state, viewerId, p.id).length;
    if (unseen > 0 && (!best || unseen > best.unseen)) best = { id: p.id, unseen };
  });
  const target = (best as { id: string } | null)?.id;
  return target ? { type: "use_ability", ability: "king", targetPlayerId: target } : null;
}

// ============================================
// DECLARAR CUNOKU (fim de jogo)
// ============================================

/** Valor médio de uma carta do baralho (≈5,5): o que o bot supõe de uma carta que não viu. */
export const UNKNOWN_CARD_ESTIMATE = 5;
/** Oponentes também trocam as cartas ruins: cada carta deles vale um pouco menos que a média. */
const OPPONENT_CARD_ESTIMATE = 4;
/** Rodada mínima para declarar, igual à regra do jogo. */
const FINISH_MIN_ROUND = 5;
/** Depois desta rodada os bots ficam mais ousados, para a partida não se arrastar. */
const LATE_ROUND = 7;

/** Pontos que o jogador acha que tem: cartas que ele conhece pelo valor, as outras pela média. */
export function estimatedHandScore(state: GameState, playerIndex: number): number {
  const player = state.players[playerIndex];
  return player.hand.reduce((sum, card, i) => sum + (knowsOwnCard(state, playerIndex, i) ? card.value : UNKNOWN_CARD_ESTIMATE), 0);
}

/** Pontos que o bot supõe para um oponente: as cartas que viu pelo valor, as outras pela média. */
function opponentEstimate(state: GameState, viewerId: string, targetId: string): number {
  const target = state.players.find((p) => p.id === targetId);
  if (!target) return 0;
  const seen = seenCardsOf(state, viewerId, targetId);
  const seenTotal = seen.reduce((sum, c) => sum + c.value, 0);
  return seenTotal + (target.hand.length - seen.length) * OPPONENT_CARD_ESTIMATE;
}

/**
 * Melhor (menor) estimativa entre os oponentes. O bot só sabe quantas cartas cada um tem
 * e o valor das cartas deles que chegou a ver (espiando ou com o Rei).
 */
function bestOpponentEstimate(state: GameState, playerIndex: number): number | null {
  const viewerId = state.players[playerIndex].id;
  const estimates = state.players.filter((_, i) => i !== playerIndex).map((p) => opponentEstimate(state, viewerId, p.id));
  return estimates.length > 0 ? Math.min(...estimates) : null;
}

/**
 * Decide se o bot declara Cunoku antes de comprar. Usa só o que um jogador de verdade saberia:
 * o valor das próprias cartas que já viu e quantas cartas os oponentes têm.
 * Quanto menor a estimativa, maior a chance; o difícil arrisca menos pontos e lê melhor a mesa.
 */
export function decideBotFinish(state: GameState, playerIndex: number, difficulty: BotDifficulty, extraBoldness = 0): boolean {
  if (state.round < FINISH_MIN_ROUND || state.isFinalRound || state.turnPhase !== "draw" || state.winnerId) return false;
  // Na reta longa da partida, cada rodada a mais deixa o bot mais disposto a encerrar
  const boldness = Math.max(0, state.round - LATE_ROUND) * 1.5 + extraBoldness;
  const score = estimatedHandScore(state, playerIndex) - boldness;
  const rival = bestOpponentEstimate(state, playerIndex);
  const random = stateRandom(state, "finish");
  // Vantagem: quanto o bot acha que está na frente do oponente mais perigoso
  const lead = rival === null ? 0 : rival - score;
  if (difficulty === "easy") return easyFinish(score, lead, random);
  if (difficulty === "medium") return mediumFinish(score, lead, random);
  return hardFinish(score, lead, random);
}

/** Fácil: declara cedo e sem muito cálculo (às vezes com a mão ruim), como um iniciante. */
function easyFinish(score: number, lead: number, random: () => number): boolean {
  let probability = 0;
  if (score < 15 || lead >= 4) probability = 0.25;
  if (score < 9 || lead >= 8) probability = 0.55;
  return random() < probability;
}

/** Médio: declara quando acha que está bem à frente. */
function mediumFinish(score: number, lead: number, random: () => number): boolean {
  let probability = 0;
  if (score < 8 || lead >= 7) probability = 0.45;
  if (score < 5 || lead >= 10) probability = 0.8;
  return random() < probability;
}

/** Difícil: lê a vantagem mais cedo e não deixa passar uma mão zerada. */
function hardFinish(score: number, lead: number, random: () => number): boolean {
  if (score <= 0) return true;
  let probability = 0;
  if (score < 6 || lead >= 6) probability = 0.6;
  if (score < 3 || lead >= 9) probability = 0.92;
  return random() < probability;
}
