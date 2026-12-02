import { describe, expect, it } from "vitest";
import type { GameState, Player } from "../schema";
import { maybeTurnPush, turnPushTarget } from "./notices";

const human = (id: string): Player => ({ id, name: id, isBot: false, isConnected: true, hand: [], score: 0, knownCards: {} });
const state = (patch: Partial<GameState> = {}): GameState => ({
  deck: [],
  discardPile: [],
  players: [human("ana"), human("bia"), { ...human("bot"), isBot: true }],
  currentPlayerIndex: 1,
  turnPhase: "draw",
  drawnCard: null,
  drawnFromDiscard: false,
  round: 3,
  winnerId: null,
  logs: [],
  ...patch,
});
const accounts = new Map([["ana", "acc-ana"], ["bia", "acc-bia"]]);

describe("aviso de vez por push", () => {
  it("avisa quem é a vez quando está com o app fechado e tem conta", () => {
    expect(turnPushTarget(state(), ["ana"], accounts, undefined)).toEqual({ accountId: "acc-bia", key: "3:1:bia" });
  });

  it("não avisa quem está conectado, bots, quem não tem conta nem partida encerrada", () => {
    expect(turnPushTarget(state(), ["ana", "bia"], accounts, undefined)).toBeNull();
    expect(turnPushTarget(state({ currentPlayerIndex: 2 }), [], accounts, undefined)).toBeNull();
    expect(turnPushTarget(state(), [], new Map(), undefined)).toBeNull();
    expect(turnPushTarget(state({ winnerId: "ana" }), [], accounts, undefined)).toBeNull();
    expect(turnPushTarget(state({ turnPhase: "action" }), [], accounts, undefined)).toBeNull();
  });

  it("um aviso por vez, mesmo com várias atualizações da mesa", async () => {
    const session: { rankPlayerIds: Map<string, string>; lastTurnPush?: string } = { rankPlayerIds: accounts };
    const sent: string[] = [];
    const send = async (accountId: string) => void sent.push(accountId);
    await maybeTurnPush(session, "ABCD", state(), [], send);
    await maybeTurnPush(session, "ABCD", state(), [], send);
    expect(sent).toEqual(["acc-bia"]);
    // Próxima rodada, mesma pessoa: avisa de novo
    await maybeTurnPush(session, "ABCD", state({ round: 4 }), [], send);
    expect(sent).toEqual(["acc-bia", "acc-bia"]);
  });
});
