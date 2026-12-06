import { describe, expect, it } from "vitest";
import { DEFAULT_RULES } from "@shared/roomRules";
import type { Player } from "@shared/schema";
import { resultCardModel } from "./resultImage";

const t = (key: string, vars: Record<string, string> = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, v), key);
const p = (id: string, score: number): Player => ({ id, name: id.toUpperCase(), isBot: false, isConnected: true, hand: [], score, knownCards: {} });

describe("imagem do resultado", () => {
  it("ordena por pontos, marca você e quem venceu, e divide a posição no empate", () => {
    const card = resultCardModel({
      players: [p("ana", 12), p("bia", 3), p("caio", 12)],
      winnerId: "bia",
      localPlayerId: "ana",
      isOffline: true,
      t,
      host: "cunoku.example",
    });
    expect(card.headline).toBe("game.winnerIs");
    expect(card.mode).toBe("share.modeBots");
    expect(card.rows.map((r) => [r.name, r.place, r.isMe, r.isWinner])).toEqual([
      ["BIA", 1, false, true],
      ["ANA", 2, true, false],
      ["CAIO", 2, false, false],
    ]);
  });

  it("quem venceu vê o próprio título; desafio diário mostra o dia", () => {
    const card = resultCardModel({ players: [p("ana", 1), p("bia", 9)], winnerId: "ana", localPlayerId: "ana", isOffline: false, dailyDay: "2026-12-06", t, host: "h" });
    expect(card.headline).toBe("share.youWon");
    expect(card.mode).toBe("share.modeDaily");
  });

  it("2 contra 2: a dupla inteira aparece como vencedora", () => {
    const players = [p("ana", 5), p("bia", 0), p("caio", 5), p("duda", 20)];
    const card = resultCardModel({
      players,
      winnerId: "ana",
      localPlayerId: "caio",
      isOffline: true,
      state: { players, rules: { ...DEFAULT_RULES, teams: true }, winningTeam: 0 },
      t,
      host: "h",
    });
    expect(card.headline).toBe("teams.won");
    expect(card.mode).toBe("share.modeTeams");
    expect(card.rows.filter((r) => r.isWinner).map((r) => r.name).sort()).toEqual(["ANA", "CAIO"]);
    expect(card.rows.every((r) => r.team === "teams.row")).toBe(true);
  });
});
