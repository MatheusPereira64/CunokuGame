import type { GameState } from "./schema";
import { phraseSignal, type TableSignal } from "./emotes";
import { didPlayerWin } from "./teams";

/** Cada bot fala no máximo uma vez nesse intervalo, para não poluir a mesa. */
export const BOT_CHAT_COOLDOWN_MS = 9000;

type Moment = { botIds: string[]; lines: TableSignal[]; chance: number };

const say = phraseSignal;

/** Momentos da partida que valem um comentário de algum bot, do mais ao menos importante. */
export function chatMoments(prev: GameState, next: GameState): Moment[] {
  const bots = next.players.filter((p) => p.isBot).map((p) => p.id);
  if (bots.length === 0) return [];
  const moments: Moment[] = [];

  if (!prev.winnerId && next.winnerId) {
    const winners = bots.filter((id) => didPlayerWin(next, id));
    const losers = bots.filter((id) => !winners.includes(id));
    if (winners.length) moments.push({ botIds: winners, lines: [say("gg"), "party", say("thanks"), "smirk"], chance: 0.6 });
    if (losers.length) moments.push({ botIds: losers, lines: [say("gg"), say("close"), "sad", "clap"], chance: 0.5 });
    return moments;
  }

  const declarer = next.finalRoundDeclarerId;
  if (declarer && declarer !== prev.finalRoundDeclarerId) {
    if (bots.includes(declarer)) moments.push({ botIds: [declarer], lines: [say("mine"), "smirk", "monocle"], chance: 0.55 });
    const others = bots.filter((id) => id !== declarer);
    if (others.length) moments.push({ botIds: others, lines: [say("sure"), "think", "wow"], chance: 0.4 });
  }

  const swap = next.lastSwap;
  if (swap && swap.count !== prev.lastSwap?.count) {
    // Quem estava na vez fez a troca; o bot do outro lado reclama
    const actor = prev.players[prev.currentPlayerIndex]?.id;
    const victims = [swap.player1Id, swap.player2Id].filter((id) => id !== actor && bots.includes(id));
    if (victims.length) moments.push({ botIds: victims, lines: [say("hey"), "angry", "monocle"], chance: 0.35 });
  }
  return moments;
}

/**
 * A fala de um bot para a mudança de estado, ou null. Só um bot fala por vez, e só se o
 * `canTalk` deixar (cooldown de quem chama).
 */
export function pickBotLine(
  prev: GameState,
  next: GameState,
  rand: () => number,
  canTalk: (botId: string) => boolean,
): { botId: string; signal: TableSignal } | null {
  for (const moment of chatMoments(prev, next)) {
    const eligible = moment.botIds.filter(canTalk);
    if (eligible.length === 0 || rand() >= moment.chance) continue;
    const botId = eligible[Math.floor(rand() * eligible.length)];
    const signal = moment.lines[Math.floor(rand() * moment.lines.length)];
    return { botId, signal };
  }
  return null;
}
