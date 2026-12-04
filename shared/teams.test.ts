import { describe, expect, it } from "vitest";
import type { GameState, Player } from "./schema";
import { DEFAULT_RULES, newTournament, settleTournament } from "./roomRules";
import { decideWinner, didPlayerWin, teamOf, teamTotals } from "./teams";

const p = (id: string, score: number): Player => ({ id, name: id, isBot: false, isConnected: true, hand: [], score, knownCards: {} });
const state = (scores: number[], teams = true): GameState => ({
  deck: [],
  discardPile: [],
  players: scores.map((s, i) => p(["ana", "bia", "caio", "duda", "eva"][i]!, s)),
  currentPlayerIndex: 0,
  turnPhase: "finished",
  drawnCard: null,
  drawnFromDiscard: false,
  round: 9,
  winnerId: null,
  logs: [],
  rules: { ...DEFAULT_RULES, teams },
});

describe("2 contra 2", () => {
  it("parceiros sentam frente a frente: assentos 1 e 3 contra 2 e 4", () => {
    const s = state([1, 2, 3, 4]);
    expect([teamOf(s, "ana"), teamOf(s, "bia"), teamOf(s, "caio"), teamOf(s, "duda")]).toEqual([0, 1, 0, 1]);
    expect(teamTotals(s)).toEqual([4, 6]);
  });

  it("vence a dupla de menor soma, mesmo sem ter o menor jogador", () => {
    // Bia fez 0, mas a dupla dela (Bia 0 + Duda 20) soma mais que Ana 5 + Caio 5
    const s = state([5, 0, 5, 20]);
    decideWinner(s);
    expect(s.winningTeam).toBe(0);
    expect(s.winnerId).toBe("ana");
    expect(didPlayerWin(s, "caio")).toBe(true);
    expect(didPlayerWin(s, "bia")).toBe(false);
  });

  it("empate na soma fica com a dupla do menor jogador", () => {
    const s = state([10, 2, 0, 8]);
    decideWinner(s);
    expect(s.winningTeam).toBe(0);
  });

  it("só vale com exatamente 4 jogadores", () => {
    const tres = state([3, 1, 2]);
    expect(teamOf(tres, "ana")).toBeNull();
    decideWinner(tres);
    expect(tres.winnerId).toBe("bia");
    expect(tres.winningTeam).toBeNull();
  });

  it("sem a regra, cada um por si", () => {
    const s = state([5, 0, 5, 20], false);
    decideWinner(s);
    expect(s.winnerId).toBe("bia");
    expect(didPlayerWin(s, "ana")).toBe(false);
  });

  it("no torneio, cada parceiro soma o total da dupla", () => {
    const s = state([5, 0, 5, 20]);
    s.tournament = newTournament(50);
    decideWinner(s);
    settleTournament(s);
    expect(s.tournament!.totals).toEqual({ ana: 10, bia: 20, caio: 10, duda: 20 });
  });
});
