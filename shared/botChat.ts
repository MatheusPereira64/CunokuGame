import type { GameState } from "./schema";
import { phraseSignal, type TableSignal } from "./emotes";
import { didPlayerWin } from "./teams";

/** Cada bot fala no máximo uma vez nesse intervalo, para não poluir a mesa. */
export const BOT_CHAT_COOLDOWN_MS = 9000;

type Moment = { botIds: string[]; lines: TableSignal[]; chance: number };

const say = phraseSignal;

/** Só entra na lista quem tem algum bot para falar. */
function moment(botIds: string[], lines: TableSignal[], chance: number): Moment[] {
  return botIds.length ? [{ botIds, lines, chance }] : [];
}

/** Fim de jogo: quem ganhou comemora, quem perdeu cumprimenta. */
function endMoments(next: GameState, bots: string[]): Moment[] {
  const winners = bots.filter((id) => didPlayerWin(next, id));
  const losers = bots.filter((id) => !winners.includes(id));
  return [
    ...moment(winners, [say("gg"), "party", say("thanks"), "smirk"], 0.6),
    ...moment(losers, [say("gg"), say("close"), "sad", "clap"], 0.5),
  ];
}

/** Alguém declarou Cunoku: o bot que declarou provoca, os outros duvidam. */
function declareMoments(prev: GameState, next: GameState, bots: string[]): Moment[] {
  const declarer = next.finalRoundDeclarerId;
  if (!declarer || declarer === prev.finalRoundDeclarerId) return [];
  return [
    ...moment(bots.filter((id) => id === declarer), [say("mine"), "smirk", "monocle"], 0.55),
    ...moment(bots.filter((id) => id !== declarer), [say("sure"), "think", "wow"], 0.4),
  ];
}

/** Quem estava na vez fez a troca; o bot do outro lado reclama. */
function swapMoments(prev: GameState, next: GameState, bots: string[]): Moment[] {
  const swap = next.lastSwap;
  if (!swap || swap.count === prev.lastSwap?.count) return [];
  const actor = prev.players[prev.currentPlayerIndex]?.id;
  const victims = [swap.player1Id, swap.player2Id].filter((id) => id !== actor && bots.includes(id));
  return moment(victims, [say("hey"), "angry", "monocle"], 0.35);
}

/** Momentos da partida que valem um comentário de algum bot, do mais ao menos importante. */
export function chatMoments(prev: GameState, next: GameState): Moment[] {
  const bots = next.players.filter((p) => p.isBot).map((p) => p.id);
  if (bots.length === 0) return [];
  if (!prev.winnerId && next.winnerId) return endMoments(next, bots);
  return [...declareMoments(prev, next, bots), ...swapMoments(prev, next, bots)];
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
