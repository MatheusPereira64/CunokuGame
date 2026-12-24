import type { GameAction, GameState } from "./schema";
import { decideBotFinish, decideBotTurn, knowsOwnCard, powerActionFor, type BotDifficulty } from "./botBrain";
import { botProfileOf } from "./botRoster";
import { replaceableIndexes } from "./cardPowers";
import { powerEnabled, powerGroupOf, type PowerGroup } from "./roomRules";
import { stateRandom } from "./seededRandom";

/**
 * Personalidade de um bot do elenco. A dificuldade continua mandando na qualidade da jogada;
 * a personalidade só puxa as escolhas: que poderes ele adora, quanto arrisca e quando declara Cunoku.
 */
export type BotPersonality = {
  /** Poderes que ele usa sempre que dá, mesmo quando outro bot faria outra coisa */
  loves: readonly PowerGroup[];
  /** Chance de usar um poder preferido (0..1) */
  loveRate: number;
  /** Chance de pôr uma carta comprada no escuro, por cima de uma que não conhece (0..1) */
  gambleRate: number;
  /** Maior valor que ele aposta no escuro */
  gambleMax: number;
  /** Pontos de ousadia para declarar Cunoku: positivo declara mais cedo, negativo espera */
  boldness: number;
};

const CALM: BotPersonality = { loves: [], loveRate: 0.8, gambleRate: 0, gambleMax: 0, boldness: 0 };

/** Um jeito de jogar por bot (o id é o do elenco em botRoster.ts). */
export const BOT_PERSONALITIES: Record<string, BotPersonality> = {
  // Comuns: um traço só, fácil de perceber
  mimi: { ...CALM, loves: ["peekOwn"], loveRate: 0.9 },
  bambu: { ...CALM, boldness: -2 },
  tico: { ...CALM, loves: ["wind"], loveRate: 0.7 },
  rubi: { ...CALM, loves: ["peekOpponent", "swap"], loveRate: 0.7 },
  dakota: { ...CALM, boldness: 2 },
  nimbus: { ...CALM, loves: ["wind"], loveRate: 0.4, boldness: 1 },
  coral: { ...CALM, loves: ["peekOwn"], loveRate: 0.8, boldness: -1 },
  bingo: { ...CALM, gambleRate: 0.5, gambleMax: 5 },
  // Raros
  kage: { ...CALM, loves: ["peekOpponent", "swap"], loveRate: 1 },
  "capitao-rum": { ...CALM, gambleRate: 0.6, gambleMax: 5, boldness: 2.5 },
  lupa: { ...CALM, loves: ["peekOwn", "peekOpponent"], loveRate: 0.9, boldness: -0.5 },
  nevoa: { ...CALM, loves: ["wind", "queen"], loveRate: 0.5 },
  cometa: { ...CALM, gambleRate: 0.25, gambleMax: 4, boldness: 1.5 },
  // Épicos
  ronin: { ...CALM, loves: ["seal", "peekOwn"], loveRate: 0.6, boldness: -0.5 },
  "conde-coringa": { ...CALM, loves: ["swap", "peekOpponent", "queen"], loveRate: 1, gambleRate: 0.5, gambleMax: 4 },
  arcano: { ...CALM, loves: ["peekOwn", "peekOpponent", "swap", "queen", "jack"], loveRate: 0.95, gambleRate: 0.6, gambleMax: 4 },
  k0: { ...CALM, loves: ["peekOwn", "swap"], loveRate: 1, gambleRate: 1, gambleMax: 4 },
  // Lendários: além do gosto, sabem que uma carta até 5 ganha, em média, de uma desconhecida
  "rei-dragao": { ...CALM, loves: ["swap", "queen", "jack"], loveRate: 1, gambleRate: 1, gambleMax: 5, boldness: 1 },
  rainha: { ...CALM, loves: ["queen", "peekOwn"], loveRate: 1, gambleRate: 1, gambleMax: 5, boldness: 1.5 },
  zyx: { ...CALM, loves: ["peekOpponent", "swap", "peekOwn"], loveRate: 1, gambleRate: 1, gambleMax: 5, boldness: 0.5 },
  imperador: { ...CALM, loves: ["king", "queen", "seal"], loveRate: 0.9, gambleRate: 1, gambleMax: 5 },
  // Natal
  floco: { ...CALM, loves: ["seal"], loveRate: 0.6, gambleRate: 0.2, gambleMax: 4 },
};

/** Acima deste ganho, trocar a carta vale mais do que qualquer poder preferido. */
const CLEAR_GAIN = 4;

/** A personalidade de quem está nesse assento; null para gente, Reflexo e bots sem elenco. */
export function personalityAt(state: GameState, playerIndex: number): BotPersonality | null {
  const profile = botProfileOf(state.players[playerIndex]);
  return profile ? (BOT_PERSONALITIES[profile.id] ?? null) : null;
}

/** A jogada base já troca uma carta alta conhecida por uma bem menor? */
function isClearGain(state: GameState, playerIndex: number, action: GameAction): boolean {
  if (action.type !== "replace_card" || !knowsOwnCard(state, playerIndex, action.handIndex)) return false;
  return state.players[playerIndex].hand[action.handIndex].value - state.drawnCard!.value >= CLEAR_GAIN;
}

function lovedPower(state: GameState, playerIndex: number, who: BotPersonality, difficulty: BotDifficulty, random: () => number): GameAction | null {
  const rank = state.drawnCard!.rank;
  const group = powerGroupOf(rank);
  if (state.drawnFromDiscard || !group || !who.loves.includes(group) || !powerEnabled(state, rank)) return null;
  // No fácil o bot ainda esquece dos poderes metade das vezes
  if (random() >= who.loveRate * (difficulty === "easy" ? 0.5 : 1)) return null;
  return powerActionFor(state, playerIndex, group);
}

function gamble(state: GameState, playerIndex: number, who: BotPersonality, random: () => number): GameAction | null {
  if (state.drawnCard!.value > who.gambleMax || random() >= who.gambleRate) return null;
  const unknown = replaceableIndexes(state, state.players[playerIndex]).find((i) => !knowsOwnCard(state, playerIndex, i));
  return unknown === undefined ? null : { type: "replace_card", handIndex: unknown };
}

/** Jogada de um bot da mesa: a da dificuldade, puxada pela personalidade dele. */
export function decideRosterTurn(state: GameState, playerIndex: number, difficulty: BotDifficulty): GameAction {
  const base = decideBotTurn(state, playerIndex, difficulty);
  const who = personalityAt(state, playerIndex);
  if (!who || state.turnPhase !== "action" || !state.drawnCard || state.forcedReplace || state.jokerRevealed) return base;
  if (isClearGain(state, playerIndex, base)) return base;
  const random = stateRandom(state, "personality");
  const loved = lovedPower(state, playerIndex, who, difficulty, random);
  if (loved) return loved;
  return (base.type === "discard_drawn" && gamble(state, playerIndex, who, random)) || base;
}

/** Declara Cunoku? A regra da dificuldade, com a ousadia do bot. */
export function decideRosterFinish(state: GameState, playerIndex: number, difficulty: BotDifficulty): boolean {
  return decideBotFinish(state, playerIndex, difficulty, personalityAt(state, playerIndex)?.boldness ?? 0);
}
