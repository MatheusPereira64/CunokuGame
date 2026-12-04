import { z } from "zod";
import type { GameState, Player, Rank } from "./schema";
import { tournamentPointsOf } from "./teams";

/**
 * Regras da sala: o host escolhe antes de começar (offline, quem cria a partida).
 * Sem regras salvas, a partida segue o jogo padrão.
 */
export const POWER_GROUPS = {
  wind: ["A", "2"],
  seal: ["3", "4"],
  peekOpponent: ["5", "6"],
  peekOwn: ["7", "8"],
  swap: ["9", "10"],
  jack: ["J"],
  queen: ["Q"],
  king: ["K"],
  joker: ["Joker"],
} as const satisfies Record<string, readonly Rank[]>;
export type PowerGroup = keyof typeof POWER_GROUPS;
export const POWER_GROUP_IDS = Object.keys(POWER_GROUPS) as PowerGroup[];

export const TURN_SECONDS_OPTIONS = [20, 30, 45, 60, 90, 120] as const;
export const FINAL_ROUNDS_OPTIONS = [1, 2, 3] as const;
/** 0 = partida avulsa; senão, o torneio acaba quando alguém soma esses pontos */
export const TOURNAMENT_OPTIONS = [0, 50, 100, 150] as const;

export const roomRulesSchema = z.object({
  turnSeconds: z.number().refine((n) => (TURN_SECONDS_OPTIONS as readonly number[]).includes(n)),
  finalRounds: z.number().refine((n) => (FINAL_ROUNDS_OPTIONS as readonly number[]).includes(n)),
  powersOff: z.array(z.enum(POWER_GROUP_IDS as [PowerGroup, ...PowerGroup[]])).max(POWER_GROUP_IDS.length),
  tournamentTarget: z.number().refine((n) => (TOURNAMENT_OPTIONS as readonly number[]).includes(n)),
  /** 2 contra 2 (só vale com exatamente 4 jogadores) */
  teams: z.boolean().default(false),
});
export type RoomRules = z.infer<typeof roomRulesSchema>;

export const DEFAULT_RULES: RoomRules = { turnSeconds: 60, finalRounds: 3, powersOff: [], tournamentTarget: 0, teams: false };

export function rulesOf(state: Pick<GameState, "rules">): RoomRules {
  return { ...DEFAULT_RULES, ...state.rules };
}

export function isDefaultRules(rules: RoomRules): boolean {
  return (
    rules.turnSeconds === DEFAULT_RULES.turnSeconds &&
    rules.finalRounds === DEFAULT_RULES.finalRounds &&
    rules.powersOff.length === 0 &&
    rules.tournamentTarget === 0 &&
    !rules.teams
  );
}

export function powerGroupOf(rank: Rank): PowerGroup | null {
  for (const id of POWER_GROUP_IDS) if ((POWER_GROUPS[id] as readonly Rank[]).includes(rank)) return id;
  return null;
}

/** O poder da carta vale nesta sala? (desligado pelo host = a carta é só pontos) */
export function powerEnabled(state: Pick<GameState, "rules">, rank: Rank | undefined): boolean {
  if (!rank) return false;
  const group = powerGroupOf(rank);
  return !group || !rulesOf(state).powersOff.includes(group);
}

export function finalRoundsOf(state: Pick<GameState, "rules">): number {
  return rulesOf(state).finalRounds;
}

export function turnTimeMsOf(state: Pick<GameState, "rules">): number {
  return rulesOf(state).turnSeconds * 1000;
}

// ============================================
// TORNEIO
// ============================================

export type TournamentState = {
  target: number;
  /** Número da partida atual, a partir de 1 */
  match: number;
  /** Pontos somados até a última partida terminada, por jogador */
  totals: Record<string, number>;
  /** Partida cujos pontos já entraram na soma (evita somar duas vezes) */
  settledMatch: number;
  /** Alguém passou da meta: vence o menor total */
  championId: string | null;
};

export function newTournament(target: number): TournamentState | undefined {
  return target > 0 ? { target, match: 1, totals: {}, settledMatch: 0, championId: null } : undefined;
}

/** Menor total vence; empate fica com quem teve menos pontos na última partida. */
function championOf(totals: Record<string, number>, players: Player[]): string | null {
  const ranked = [...players].sort((a, b) => (totals[a.id] ?? 0) - (totals[b.id] ?? 0) || a.score - b.score);
  return ranked[0]?.id ?? null;
}

/**
 * Partida terminou: soma os pontos no torneio (uma vez só) e vê se alguém passou da meta.
 * Muda o estado no lugar; sem torneio ou sem vencedor, não faz nada.
 */
export function settleTournament(state: GameState): void {
  const t = state.tournament;
  if (!t || !state.winnerId || t.settledMatch === t.match) return;
  for (const p of state.players) t.totals[p.id] = (t.totals[p.id] ?? 0) + tournamentPointsOf(state, p);
  t.settledMatch = t.match;
  if (state.players.some((p) => (t.totals[p.id] ?? 0) >= t.target)) t.championId = championOf(t.totals, state.players);
}

/**
 * O que passa para a próxima partida: as regras sempre; o torneio continua somando
 * ou, se já teve campeão, recomeça do zero com a mesma meta.
 */
export function carryToNextMatch(prev: GameState): Pick<GameState, "rules" | "tournament"> {
  const rules = prev.rules;
  const t = prev.tournament;
  if (!t) return { rules };
  if (t.championId) return { rules, tournament: newTournament(t.target) };
  return { rules, tournament: { ...t, totals: { ...t.totals }, match: t.match + 1 } };
}

/** Classificação do torneio (menor total primeiro), para mostrar no fim de cada partida. */
export function tournamentStandings(state: GameState): { id: string; name: string; total: number }[] {
  const t = state.tournament;
  if (!t) return [];
  return state.players
    .map((p) => ({ id: p.id, name: p.name, total: t.totals[p.id] ?? 0 }))
    .sort((a, b) => a.total - b.total);
}
