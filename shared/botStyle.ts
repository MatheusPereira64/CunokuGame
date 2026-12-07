import type { GameAction, GameState } from "./schema";
import { decideBotFinish, decideBotTurn, estimatedHandScore, plainCardAction } from "./botBrain";
import { replaceableIndexes } from "./cardPowers";
import { powerEnabled, powerGroupOf } from "./roomRules";
import { stateRandom } from "./seededRandom";

/**
 * Bot "Reflexo": joga como você. O aparelho conta as suas escolhas (sem enviar nada)
 * e o bot copia as tendências: quanto usa poderes, que cartas guarda e quando declara Cunoku.
 */

/** Contagens brutas das suas jogadas, guardadas no aparelho. */
export type StyleStats = {
  /** Cartas com poder compradas (poder ligado na sala) */
  powerChances: number;
  /** Dessas, quantas você usou o poder */
  powersUsed: number;
  /** Cartas compradas sem poder usado: guardou na mão ou descartou */
  plainDraws: number;
  /** Dessas, quantas guardou na mão */
  kept: number;
  /** Soma do valor das cartas guardadas */
  keptValueSum: number;
  /** Partidas que terminaram com você na mesa */
  games: number;
  /** Vezes que você declarou Cunoku */
  declares: number;
  /** Soma das rodadas em que declarou */
  declareRoundSum: number;
};

export const EMPTY_STYLE_STATS: StyleStats = {
  powerChances: 0,
  powersUsed: 0,
  plainDraws: 0,
  kept: 0,
  keptValueSum: 0,
  games: 0,
  declares: 0,
  declareRoundSum: 0,
};

/** O perfil que o bot usa, já em taxas. */
export type PlayStyle = {
  /** Chance de usar o poder da carta comprada (0..1) */
  powerRate: number;
  /** Chance de guardar uma carta comprada em vez de descartar (0..1) */
  keepRate: number;
  /** Maior valor que você costuma guardar numa carta que não conhece */
  keepMaxValue: number;
  /** Rodada típica em que você declara; null = ainda não declarou */
  declareRound: number | null;
  /** Parte das partidas em que você declara (0..1) */
  declareRate: number;
};

/** Jogadas mínimas para o perfil valer; antes disso o Reflexo joga como um jogador médio. */
export const STYLE_MIN_SAMPLES = 8;

export const DEFAULT_STYLE: PlayStyle = { powerRate: 0.7, keepRate: 0.45, keepMaxValue: 3, declareRound: null, declareRate: 0.3 };

/** Mistura o que já se sabe com o padrão: poucas jogadas puxam pouco. */
function blend(count: number, rate: number, fallback: number): number {
  const weight = Math.min(1, count / (STYLE_MIN_SAMPLES * 2));
  return fallback + (rate - fallback) * weight;
}

export function styleFromStats(stats: StyleStats): PlayStyle {
  const powerRate = stats.powerChances > 0 ? stats.powersUsed / stats.powerChances : DEFAULT_STYLE.powerRate;
  const keepRate = stats.plainDraws > 0 ? stats.kept / stats.plainDraws : DEFAULT_STYLE.keepRate;
  const avgKept = stats.kept > 0 ? stats.keptValueSum / stats.kept : DEFAULT_STYLE.keepMaxValue;
  return {
    powerRate: blend(stats.powerChances, powerRate, DEFAULT_STYLE.powerRate),
    keepRate: blend(stats.plainDraws, keepRate, DEFAULT_STYLE.keepRate),
    // Guarda até um pouco acima da média do que você guarda, entre 1 e 7
    keepMaxValue: Math.max(1, Math.min(7, Math.round(blend(stats.kept, avgKept + 1, DEFAULT_STYLE.keepMaxValue)))),
    declareRound: stats.declares > 0 ? Math.round(stats.declareRoundSum / stats.declares) : null,
    declareRate: stats.games > 0 ? blend(stats.games, Math.min(1, stats.declares / stats.games), DEFAULT_STYLE.declareRate) : DEFAULT_STYLE.declareRate,
  };
}

/** Já tem jogadas suficientes para o Reflexo parecer com você? */
export function styleIsReady(stats: StyleStats): boolean {
  return stats.powerChances + stats.plainDraws >= STYLE_MIN_SAMPLES;
}

/** Conta uma jogada sua. `state` é o estado de antes da jogada. */
export function recordStyleAction(stats: StyleStats, state: GameState, playerId: string, action: GameAction): StyleStats {
  const me = state.players[state.currentPlayerIndex];
  if (!me || me.id !== playerId || state.winnerId) return stats;
  if (action.type === "declare_finish") {
    return { ...stats, declares: stats.declares + 1, declareRoundSum: stats.declareRoundSum + state.round };
  }
  const drawn = state.drawnCard;
  // Valete obriga a trocar e o Coringa revelado obriga a descartar: não dizem nada do estilo
  if (!drawn || state.turnPhase !== "action" || state.forcedReplace || state.jokerRevealed) return stats;
  const hasPower = !state.drawnFromDiscard && powerGroupOf(drawn.rank) !== null && powerEnabled(state, drawn.rank);
  const next = { ...stats };
  if (hasPower) {
    next.powerChances += 1;
    if (action.type === "use_ability") {
      next.powersUsed += 1;
      return next;
    }
  }
  if (action.type === "replace_card") {
    next.plainDraws += 1;
    next.kept += 1;
    next.keptValueSum += drawn.value;
  } else if (action.type === "discard_drawn") {
    next.plainDraws += 1;
  } else if (!hasPower) {
    return stats;
  }
  return next;
}

/** Fim de partida com você na mesa (conta para a taxa de declarar). */
export function recordStyleGame(stats: StyleStats): StyleStats {
  return { ...stats, games: stats.games + 1 };
}

/** Jogada do Reflexo: parte do bot difícil e puxa as escolhas para o seu estilo. */
export function decideStyledTurn(state: GameState, playerIndex: number, style: PlayStyle): GameAction {
  const base = decideBotTurn(state, playerIndex, "hard");
  if (state.turnPhase !== "action" || !state.drawnCard || state.forcedReplace || state.jokerRevealed) return base;
  const random = stateRandom(state, "style");
  let action = base;
  // Você quase não usa poderes: o Reflexo também deixa passar
  if (action.type === "use_ability" && random() >= style.powerRate) action = plainCardAction(state, playerIndex);
  // Você gosta de guardar a carta comprada numa carta que não conhece
  if (action.type === "discard_drawn" && state.drawnCard.value <= style.keepMaxValue && random() < style.keepRate) {
    const player = state.players[playerIndex];
    const unknown = replaceableIndexes(state, player).find((i) => !player.knownCards[i.toString()]);
    if (unknown !== undefined) return { type: "replace_card", handIndex: unknown };
  }
  return action;
}

/**
 * Declarar Cunoku do seu jeito: antes da rodada em que você costuma declarar, só com a mão zerada;
 * depois dela, mais ousado se você declara muito, mais cauteloso se quase nunca declara.
 */
export function decideStyledFinish(state: GameState, playerIndex: number, style: PlayStyle): boolean {
  if (style.declareRound !== null && state.round < style.declareRound) {
    return decideBotFinish(state, playerIndex, "hard") && estimatedHandScore(state, playerIndex) <= 0;
  }
  if (style.declareRate >= 0.6) return decideBotFinish(state, playerIndex, "hard");
  if (style.declareRate <= 0.15) return decideBotFinish(state, playerIndex, "medium") && estimatedHandScore(state, playerIndex) < 5;
  return decideBotFinish(state, playerIndex, "medium");
}
