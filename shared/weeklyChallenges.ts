import type { GameState } from "./schema";
import type { FeatId, MatchTally } from "./matchFeats";
import { didPlayerWin, teamsActive } from "./teams";

/**
 * Desafios da semana: 3 por semana, sorteados pela própria semana (iguais para todo mundo),
 * contados no aparelho. Completar desafios no total libera cosméticos exclusivos.
 */
export const CHALLENGE_IDS = [
  "play_5",
  "win_3",
  "win_online",
  "hard_2",
  "declare_win",
  "low_5",
  "powers_10",
  "team_win",
  "tournament_win",
] as const;
export type ChallengeId = (typeof CHALLENGE_IDS)[number];

export const CHALLENGE_TARGETS: Record<ChallengeId, number> = {
  play_5: 5,
  win_3: 3,
  win_online: 1,
  hard_2: 2,
  declare_win: 1,
  low_5: 1,
  powers_10: 10,
  team_win: 1,
  tournament_win: 1,
};

/** Quantos desafios completos (no total, somando as semanas) liberam cada conquista. */
export const WEEKLY_FEATS: { feat: FeatId; completed: number }[] = [
  { feat: "weekly_3", completed: 3 },
  { feat: "weekly_10", completed: 10 },
];

export const CHALLENGES_PER_WEEK = 3;

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Os 3 desafios da semana, sempre os mesmos para a mesma semana. */
export function challengesForWeek(week: string): ChallengeId[] {
  return [...CHALLENGE_IDS]
    .map((id) => ({ id, order: hash(`${week}:${id}`) }))
    .sort((a, b) => a.order - b.order)
    .slice(0, CHALLENGES_PER_WEEK)
    .map((c) => c.id);
}

export type MatchContext = {
  state: GameState;
  playerId: string;
  tally: MatchTally;
  /** Partida contra bots (offline) e a dificuldade deles */
  vsBots: boolean;
  difficulty?: "easy" | "medium" | "hard";
};

/** Quanto esta partida terminada avança cada desafio. */
export function matchContribution(ctx: MatchContext): Record<ChallengeId, number> {
  const { state, playerId } = ctx;
  const me = state.players.find((p) => p.id === playerId);
  const won = didPlayerWin(state, playerId);
  const championMe = !!state.tournament?.championId && didTournamentWin(state, playerId);
  return {
    play_5: 1,
    win_3: won ? 1 : 0,
    win_online: won && !ctx.vsBots && !state.dailyDay ? 1 : 0,
    hard_2: won && ctx.vsBots && ctx.difficulty === "hard" ? 1 : 0,
    declare_win: won && state.finalRoundDeclarerId === playerId ? 1 : 0,
    low_5: me && me.score <= 5 ? 1 : 0,
    powers_10: ctx.tally.powersUsed ?? 0,
    team_win: won && teamsActive(state) ? 1 : 0,
    tournament_win: championMe ? 1 : 0,
  };
}

/** Campeão do torneio: o próprio jogador, ou o parceiro dele em 2 contra 2. */
function didTournamentWin(state: GameState, playerId: string): boolean {
  const champion = state.tournament?.championId;
  if (!champion) return false;
  if (champion === playerId) return true;
  if (!teamsActive(state)) return false;
  const index = (id: string) => state.players.findIndex((p) => p.id === id);
  return index(champion) % 2 === index(playerId) % 2;
}

export type WeeklyProgress = {
  week: string;
  progress: Partial<Record<ChallengeId, number>>;
  /** Desafios desta semana já completos */
  done: ChallengeId[];
  /** Desafios completos somando todas as semanas */
  totalDone: number;
};

export function emptyProgress(week: string, totalDone = 0): WeeklyProgress {
  return { week, progress: {}, done: [], totalDone };
}

/**
 * Soma a partida ao progresso da semana. Semana nova zera o progresso (o total continua).
 * Devolve os desafios completados agora e as conquistas que passaram a valer.
 */
export function applyMatchToWeekly(
  current: WeeklyProgress | null,
  week: string,
  contribution: Record<ChallengeId, number>,
): { next: WeeklyProgress; completed: ChallengeId[]; feats: FeatId[] } {
  const base = current && current.week === week ? current : emptyProgress(week, current?.totalDone ?? 0);
  const next: WeeklyProgress = { ...base, progress: { ...base.progress }, done: [...base.done] };
  const completed: ChallengeId[] = [];
  for (const id of challengesForWeek(week)) {
    if (next.done.includes(id)) continue;
    const value = Math.min(CHALLENGE_TARGETS[id], (next.progress[id] ?? 0) + contribution[id]);
    next.progress[id] = value;
    if (value >= CHALLENGE_TARGETS[id]) {
      next.done.push(id);
      completed.push(id);
    }
  }
  next.totalDone = base.totalDone + completed.length;
  const feats = WEEKLY_FEATS.filter((f) => base.totalDone < f.completed && next.totalDone >= f.completed).map((f) => f.feat);
  return { next, completed, feats };
}
