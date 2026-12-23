import { z } from "zod";
import type { GameState } from "@shared/schema";
import { BOT_ROSTER } from "@shared/botRoster";
import { FINAL_ROUNDS_OPTIONS, POWER_GROUP_IDS, rulesOf, type PowerGroup } from "@shared/roomRules";
import { DEFAULT_CLOUD_SERVER, isNativeApp } from "@/lib/gameServer";

/**
 * Link de desafio: leva só o necessário para repetir a partida (semente, bots, regras) e a
 * pontuação a bater. Nenhum nome vai junto: quem manda a mensagem já é o amigo.
 */
export type ChallengeLink = {
  seed: string;
  points: number;
  level: "easy" | "medium" | "hard";
  botIds: string[];
  finalRounds: number;
  powersOff: PowerGroup[];
  teams: boolean;
};

const PATH = "/desafio/";
const ROSTER_IDS = new Set(BOT_ROSTER.map((bot) => bot.id));

/** Formato compacto no link: [versão, semente, pontos, nível, bots, voltas finais, poderes desligados, duplas] */
const packed = z
  .tuple([
    z.literal(1),
    z.string().regex(/^[a-z0-9]{6,32}$/),
    z.number().int().min(-20).max(500),
    z.enum(["easy", "medium", "hard"]),
    z.array(z.string().refine((id) => ROSTER_IDS.has(id))).min(1).max(5),
    z.number().refine((n) => (FINAL_ROUNDS_OPTIONS as readonly number[]).includes(n)),
    z.array(z.enum(POWER_GROUP_IDS as [PowerGroup, ...PowerGroup[]])).max(POWER_GROUP_IDS.length),
    z.union([z.literal(0), z.literal(1)]),
  ])
  // Bots repetidos não existem numa partida; duplas só com quatro na mesa
  .refine(([, , , , bots, , , teams]) => new Set(bots).size === bots.length && (teams === 0 || bots.length === 3));

export function encodeChallenge(link: ChallengeLink): string {
  const data = [1, link.seed, link.points, link.level, link.botIds, link.finalRounds, link.powersOff, link.teams ? 1 : 0];
  return btoa(JSON.stringify(data)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** null = link quebrado, cortado ou inventado. */
export function decodeChallenge(code: string): ChallengeLink | null {
  if (code.length > 600) return null;
  try {
    const parsed = packed.safeParse(JSON.parse(atob(code.replaceAll("-", "+").replaceAll("_", "/"))));
    if (!parsed.success) return null;
    const [, seed, points, level, botIds, finalRounds, powersOff, teams] = parsed.data;
    return { seed, points, level, botIds, finalRounds, powersOff, teams: teams === 1 };
  } catch {
    return null;
  }
}

/** O desafio que esta partida terminada gera; null quando ela não dá para repetir (tutorial, Reflexo, online). */
export function challengeFromMatch(state: GameState, playerId: string, level: ChallengeLink["level"]): ChallengeLink | null {
  const me = state.players.find((p) => p.id === playerId);
  const botIds = state.players.filter((p) => p.isBot).map((p) => p.botId);
  if (!state.seed || state.dailyDay || !state.winnerId || !me || botIds.length === 0 || botIds.some((id) => !id)) return null;
  const rules = rulesOf(state);
  return {
    seed: state.seed,
    points: me.score,
    level,
    botIds: botIds as string[],
    finalRounds: rules.finalRounds,
    powersOff: rules.powersOff,
    teams: rules.teams && botIds.length === 3,
  };
}

/** Endereço que qualquer aparelho abre. */
export function challengeUrl(link: ChallengeLink): string {
  const origin = isNativeApp() ? DEFAULT_CLOUD_SERVER : window.location.origin;
  return `${String(origin).replace(/\/$/, "")}${PATH}${encodeChallenge(link)}`;
}

/** Caminho da tela do desafio para um link aberto pelo app (https ou cunoku://desafio/...). */
export function challengePathFromUrl(input: string): string | null {
  const code = /(?:^cunoku:\/\/desafio\/|\/desafio\/)([A-Za-z0-9_-]+)/.exec(input.trim())?.[1];
  return code ? `${PATH}${code}` : null;
}
