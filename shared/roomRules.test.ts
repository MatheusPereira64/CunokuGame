import { describe, expect, it } from "vitest";
import type { Card, GameState, Player } from "./schema";
import { carryToNextMatch, DEFAULT_RULES, newTournament, powerEnabled, roomRulesSchema, settleTournament, tournamentStandings } from "./roomRules";
import { decideBotTurn } from "./botBrain";
import { GameLogic } from "../server/game";

const card = (rank: Card["rank"], value: number, id: string): Card => ({ id, suit: "spades", rank, value, isFaceUp: false });
const player = (id: string, score = 0, isBot = false): Player => ({ id, name: id.toUpperCase(), isBot, isConnected: true, hand: [], score, knownCards: {} });
const base = (patch: Partial<GameState> = {}): GameState => ({
  deck: [],
  discardPile: [],
  players: [player("ana"), player("bia")],
  currentPlayerIndex: 0,
  turnPhase: "draw",
  drawnCard: null,
  drawnFromDiscard: false,
  round: 6,
  winnerId: null,
  logs: [],
  ...patch,
});

describe("regras da sala", () => {
  it("aceita só os valores do menu", () => {
    expect(roomRulesSchema.safeParse({ ...DEFAULT_RULES, turnSeconds: 45, powersOff: ["king"] }).success).toBe(true);
    expect(roomRulesSchema.safeParse({ ...DEFAULT_RULES, turnSeconds: 7 }).success).toBe(false);
    expect(roomRulesSchema.safeParse({ ...DEFAULT_RULES, powersOff: ["hack"] }).success).toBe(false);
  });

  it("poder desligado: a carta vale só os pontos", () => {
    const rules = { ...DEFAULT_RULES, powersOff: ["king" as const, "swap" as const] };
    expect(powerEnabled({ rules }, "K")).toBe(false);
    expect(powerEnabled({ rules }, "10")).toBe(false);
    expect(powerEnabled({ rules }, "7")).toBe(true);
    expect(powerEnabled({}, "K")).toBe(true);
  });

  it("servidor ignora o poder desligado e o bot não tenta usar", () => {
    const rules = { ...DEFAULT_RULES, powersOff: ["peekOwn" as const] };
    const s = base({ rules, turnPhase: "action", drawnCard: card("7", 7, "d7"), players: [{ ...player("ana"), hand: [card("9", 9, "h0")] }, player("bia")] });
    const after = GameLogic.processAction(s, { type: "use_ability", ability: "peek_own", targetPlayerId: "ana", targetCardIndex: 0 }, "ana").newState;
    expect(after.drawnCard?.id).toBe("d7");
    expect(after.players[0]!.knownCards["0"]).toBeUndefined();
    const bot = { ...player("bot", 0, true), hand: [card("9", 9, "b0"), card("9", 9, "b1")] };
    const botState = base({ rules, turnPhase: "action", drawnCard: card("7", 7, "d7"), players: [bot, player("bia")] });
    expect(decideBotTurn(botState, 0, "hard").type).not.toBe("use_ability");
  });

  it("Cunoku usa as rodadas finais da sala e grava a rodada da declaração", () => {
    const s = base({ rules: { ...DEFAULT_RULES, finalRounds: 1 }, round: 7 });
    const after = GameLogic.processAction(s, { type: "declare_finish" }, "ana").newState;
    expect(after.finalRoundsLeft).toBe(1);
    expect(after.declaredRound).toBe(7);
  });
});

describe("torneio", () => {
  const finished = (scores: [number, number], t = newTournament(50)!) =>
    base({ winnerId: "ana", tournament: t, players: [player("ana", scores[0]), player("bia", scores[1])] });

  it("soma os pontos uma vez por partida", () => {
    const s = finished([10, 20]);
    settleTournament(s);
    settleTournament(s);
    expect(s.tournament!.totals).toEqual({ ana: 10, bia: 20 });
    expect(s.tournament!.championId).toBeNull();
  });

  it("quem passar da meta encerra; vence o menor total", () => {
    const s = finished([15, 40], { target: 50, match: 3, totals: { ana: 30, bia: 20 }, settledMatch: 2, championId: null });
    settleTournament(s);
    expect(s.tournament!.totals).toEqual({ ana: 45, bia: 60 });
    expect(s.tournament!.championId).toBe("ana");
    expect(tournamentStandings(s).map((r) => r.id)).toEqual(["ana", "bia"]);
  });

  it("a próxima partida continua somando; depois do campeão, recomeça", () => {
    const s = finished([10, 20]);
    settleTournament(s);
    const next = carryToNextMatch(s);
    expect(next.tournament).toMatchObject({ match: 2, totals: { ana: 10, bia: 20 }, championId: null });
    s.tournament!.championId = "ana";
    expect(carryToNextMatch(s).tournament).toMatchObject({ match: 1, totals: {}, target: 50 });
  });

  it("partida avulsa não cria torneio", () => {
    expect(newTournament(0)).toBeUndefined();
  });
});
