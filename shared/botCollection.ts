import type { GameState } from "./schema";
import type { FeatId } from "./matchFeats";
import { BOT_ROSTER, botProfileOf, type BotProfile } from "./botRoster";
import { didPlayerWin, teamOf } from "./teams";

/** Quantas partidas terminou contra o bot e quantas delas venceu. */
export type BotRecord = { met: number; beaten: number };
export type BotCollection = Record<string, BotRecord>;

/** Os bots que contam para completar o álbum (os de evento são um bônus). */
export const ALBUM_BOTS: readonly BotProfile[] = BOT_ROSTER.filter((bot) => bot.rarity !== "seasonal");

/** Bots do elenco que jogaram contra você; em dupla, o parceiro não conta. */
function rivalBots(state: GameState, playerId: string): BotProfile[] {
  const myTeam = teamOf(state, playerId);
  return state.players.flatMap((p) => {
    const bot = botProfileOf(p);
    return bot && (myTeam === null || teamOf(state, p.id) !== myTeam) ? [bot] : [];
  });
}

/** Partida terminou: anota os bots da mesa. `firstWins` são os vencidos pela primeira vez. */
export function applyMatchToCollection(prev: BotCollection, state: GameState, playerId: string): { next: BotCollection; firstWins: string[] } {
  if (!state.winnerId || !state.players.some((p) => p.id === playerId)) return { next: prev, firstWins: [] };
  const won = didPlayerWin(state, playerId);
  const next = { ...prev };
  const firstWins: string[] = [];
  for (const bot of rivalBots(state, playerId)) {
    const before = next[bot.id] ?? { met: 0, beaten: 0 };
    next[bot.id] = { met: before.met + 1, beaten: before.beaten + (won ? 1 : 0) };
    if (won && before.beaten === 0) firstWins.push(bot.id);
  }
  return { next, firstWins };
}

export function beatenCount(collection: BotCollection): number {
  return ALBUM_BOTS.filter((bot) => (collection[bot.id]?.beaten ?? 0) > 0).length;
}

/** Conquistas que o álbum já merece (quem chama tira as que o jogador já tem). */
export function collectionFeats(collection: BotCollection): FeatId[] {
  const beat = (bot: BotProfile) => (collection[bot.id]?.beaten ?? 0) > 0;
  const feats: FeatId[] = [];
  if (BOT_ROSTER.some((bot) => bot.rarity === "legendary" && beat(bot))) feats.push("legend_slayer");
  if (ALBUM_BOTS.every(beat)) feats.push("full_album");
  if (BOT_ROSTER.some((bot) => bot.id === "floco" && beat(bot))) feats.push("snow_day");
  return feats;
}
