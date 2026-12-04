import type { GameState, Player } from "./schema";
import { rulesOf } from "./roomRules";

/**
 * Partidas 2 contra 2: com a regra ligada e exatamente 4 jogadores, os parceiros sentam
 * frente a frente (assentos 1 e 3 = equipe A; 2 e 4 = equipe B). Vence a dupla com menos pontos.
 */
export type TeamId = 0 | 1;
export const TEAM_LABELS = ["A", "B"] as const;

export function teamsActive(state: Pick<GameState, "rules" | "players">): boolean {
  return rulesOf(state).teams && state.players.length === 4;
}

export function teamOf(state: Pick<GameState, "rules" | "players">, playerId: string): TeamId | null {
  if (!teamsActive(state)) return null;
  const index = state.players.findIndex((p) => p.id === playerId);
  return index < 0 ? null : ((index % 2) as TeamId);
}

export function teamMembers(state: Pick<GameState, "players">, team: TeamId): Player[] {
  return state.players.filter((_, i) => i % 2 === team);
}

export function teamTotals(state: Pick<GameState, "players">): [number, number] {
  const sum = (team: TeamId) => teamMembers(state, team).reduce((s, p) => s + p.score, 0);
  return [sum(0), sum(1)];
}

/**
 * Decide o vencedor com os pontos já calculados. Sozinho: menor pontuação.
 * Em equipes: dupla de menor soma (empate fica com quem tem o menor jogador) e
 * winnerId é o melhor jogador dessa dupla, para as telas que mostram um nome.
 */
export function decideWinner(state: GameState): void {
  const best = (players: Player[]) => [...players].sort((a, b) => a.score - b.score)[0]!;
  if (!teamsActive(state)) {
    state.winnerId = best(state.players).id;
    state.winningTeam = null;
    return;
  }
  const [a, b] = teamTotals(state);
  let team: TeamId;
  if (a !== b) team = a < b ? 0 : 1;
  else team = best(teamMembers(state, 0)).score <= best(teamMembers(state, 1)).score ? 0 : 1;
  state.winningTeam = team;
  state.winnerId = best(teamMembers(state, team)).id;
}

/** O jogador venceu? Em equipes, a vitória vale para os dois parceiros. */
export function didPlayerWin(state: GameState, playerId: string): boolean {
  if (!state.winnerId) return false;
  const team = teamOf(state, playerId);
  if (team === null || state.winningTeam == null) return state.winnerId === playerId;
  return team === state.winningTeam;
}

/** Pontos que contam no torneio para cada jogador: em equipes, a soma da dupla. */
export function tournamentPointsOf(state: GameState, player: Player): number {
  const team = teamOf(state, player.id);
  return team === null ? player.score : teamTotals(state)[team];
}
