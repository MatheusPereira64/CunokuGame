import type { Player } from "@shared/schema";

type Track = { file: string; chance: number };

/** Cada partida sorteia uma destas faixas. As chances somam 1. */
const GAME_TRACKS: readonly Track[] = [
  { file: "/audio/soundtrack/match-pai-de-familia.mp3", chance: 0.2 },
  { file: "/audio/soundtrack/match-frenzy.mp3", chance: 0.2 },
  { file: "/audio/soundtrack/match-brisa-de-bambu.mp3", chance: 0.3 },
  { file: "/audio/soundtrack/match-festival-das-lanternas.mp3", chance: 0.3 },
];

/** Bots com trilha própria: ela toca quando ele está na mesa, e em nenhuma outra partida. */
const BOT_TRACKS: Record<string, readonly Track[] | undefined> = {
  imperador: [
    { file: "/audio/soundtrack/bot-imperador-shenyang.mp3", chance: 0.5 },
    { file: "/audio/soundtrack/bot-imperador-chinatown.mp3", chance: 0.5 },
  ],
};

/** Faixas que podem tocar na partida, com ou sem um bot de trilha própria. */
export function tracksFor(musicBotId?: string): readonly Track[] {
  return (musicBotId && BOT_TRACKS[musicBotId]) || GAME_TRACKS;
}

/** O bot da mesa que traz a própria música, se houver. */
export function musicBotOf(players: readonly Pick<Player, "isBot" | "botId">[] | undefined): string | undefined {
  return players?.find((p) => p.isBot && p.botId && BOT_TRACKS[p.botId])?.botId;
}
