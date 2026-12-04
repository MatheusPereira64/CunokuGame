import { describe, expect, it } from "vitest";
import type { GameState, Player } from "./schema";
import { DEFAULT_RULES } from "./roomRules";
import { EMPTY_TALLY, tallyAction } from "./matchFeats";
import {
  applyMatchToWeekly,
  challengesForWeek,
  CHALLENGE_IDS,
  CHALLENGE_TARGETS,
  matchContribution,
  type ChallengeId,
} from "./weeklyChallenges";

const p = (id: string, score: number): Player => ({ id, name: id, isBot: false, isConnected: true, hand: [], score, knownCards: {} });
const finished = (patch: Partial<GameState> = {}): GameState => ({
  deck: [],
  discardPile: [],
  players: [p("ana", 3), p("bia", 12)],
  currentPlayerIndex: 0,
  turnPhase: "finished",
  drawnCard: null,
  drawnFromDiscard: false,
  round: 9,
  winnerId: "ana",
  logs: [],
  ...patch,
});
const only = (id: ChallengeId, n = 1) => Object.fromEntries(CHALLENGE_IDS.map((c) => [c, c === id ? n : 0])) as Record<ChallengeId, number>;

describe("desafios da semana", () => {
  it("sorteia 3 desafios diferentes, sempre os mesmos para a mesma semana", () => {
    const a = challengesForWeek("2026-W49");
    expect(a).toHaveLength(3);
    expect(new Set(a).size).toBe(3);
    expect(challengesForWeek("2026-W49")).toEqual(a);
    const weeks = ["2026-W49", "2026-W50", "2026-W51", "2026-W52", "2027-W01"].map((w) => challengesForWeek(w).join());
    expect(new Set(weeks).size).toBeGreaterThan(1);
  });

  it("conta a partida: vitória, Cunoku declarado, pontuação baixa e poderes usados", () => {
    let tally = EMPTY_TALLY;
    const s = finished({ finalRoundDeclarerId: "ana" });
    tally = tallyAction(tally, s, "ana", { type: "use_ability", ability: "peek_own" } as never);
    tally = tallyAction(tally, s, "ana", { type: "use_ability", ability: "queen" } as never);
    const c = matchContribution({ state: s, playerId: "ana", tally, vsBots: true, difficulty: "hard" });
    expect(c).toMatchObject({ play_5: 1, win_3: 1, hard_2: 1, declare_win: 1, low_5: 1, powers_10: 2, win_online: 0, team_win: 0 });
    const lost = matchContribution({ state: s, playerId: "bia", tally: EMPTY_TALLY, vsBots: false });
    expect(lost).toMatchObject({ play_5: 1, win_3: 0, win_online: 0, low_5: 0 });
  });

  it("vitória em equipe conta para o parceiro", () => {
    const s = finished({
      players: [p("ana", 5), p("bia", 0), p("caio", 5), p("duda", 20)],
      rules: { ...DEFAULT_RULES, teams: true },
      winnerId: "ana",
      winningTeam: 0,
    });
    expect(matchContribution({ state: s, playerId: "caio", tally: EMPTY_TALLY, vsBots: false })).toMatchObject({ win_3: 1, team_win: 1, win_online: 1 });
  });

  it("completa o desafio uma vez, não passa da meta e libera o prêmio no total certo", () => {
    const week = "2026-W49";
    const [first] = challengesForWeek(week) as [ChallengeId];
    let r = applyMatchToWeekly(null, week, only(first, CHALLENGE_TARGETS[first] + 5));
    expect(r.completed).toEqual([first]);
    expect(r.next.progress[first]).toBe(CHALLENGE_TARGETS[first]);
    r = applyMatchToWeekly(r.next, week, only(first, 5));
    expect(r.completed).toEqual([]);
    expect(r.next.totalDone).toBe(1);

    // 3 desafios completos no total: libera a primeira recompensa
    const done2 = { ...r.next, totalDone: 2 };
    const second = challengesForWeek(week)[1]!;
    const r2 = applyMatchToWeekly(done2, week, only(second, 99));
    expect(r2.feats).toEqual(["weekly_3"]);
  });

  it("semana nova zera o progresso e mantém o total", () => {
    const r = applyMatchToWeekly({ week: "2026-W48", progress: { win_3: 2 }, done: ["play_5"], totalDone: 4 }, "2026-W49", only("play_5", 0));
    expect(r.next).toMatchObject({ week: "2026-W49", done: [], totalDone: 4 });
    expect(r.next.progress.win_3 ?? 0).toBe(0);
  });
});
