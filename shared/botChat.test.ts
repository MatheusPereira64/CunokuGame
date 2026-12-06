import { describe, expect, it } from "vitest";
import type { GameState, Player } from "./schema";
import { chatMoments, pickBotLine } from "./botChat";
import { isTableSignal, phraseOf } from "./emotes";

const p = (id: string, isBot: boolean, score = 5): Player => ({ id, name: id, isBot, isConnected: true, hand: [], score, knownCards: {} });
const state = (over: Partial<GameState> = {}): GameState => ({
  deck: [],
  discardPile: [],
  players: [p("ana", false, 9), p("bot1", true, 2), p("bot2", true, 7)],
  currentPlayerIndex: 0,
  turnPhase: "draw",
  drawnCard: null,
  drawnFromDiscard: false,
  round: 3,
  winnerId: null,
  logs: [],
  ...over,
});
const always = () => 0;
const never = () => 0.99;

describe("frases prontas", () => {
  it("só aceita emotes e frases da lista", () => {
    expect(isTableSignal("fire")).toBe(true);
    expect(isTableSignal("say_gg")).toBe(true);
    expect(isTableSignal("say_<b>oi</b>")).toBe(false);
    expect(isTableSignal("oi")).toBe(false);
    expect(phraseOf("say_hey")).toBe("hey");
    expect(phraseOf("fire")).toBeUndefined();
  });
});

describe("bots falando", () => {
  it("nada acontece: ninguém fala", () => {
    expect(pickBotLine(state(), state({ round: 4 }), always, () => true)).toBeNull();
  });

  it("no fim, quem venceu e quem perdeu comentam (vencedor primeiro)", () => {
    const moments = chatMoments(state(), state({ winnerId: "bot1", turnPhase: "finished" }));
    expect(moments.map((m) => m.botIds)).toEqual([["bot1"], ["bot2"]]);
    expect(pickBotLine(state(), state({ winnerId: "bot1" }), always, () => true)?.botId).toBe("bot1");
  });

  it("Cunoku de um humano faz os bots duvidarem; o bot que declara se gaba", () => {
    const human = chatMoments(state(), state({ finalRoundDeclarerId: "ana", isFinalRound: true }));
    expect(human).toHaveLength(1);
    expect(human[0]!.botIds).toEqual(["bot1", "bot2"]);
    const bot = chatMoments(state(), state({ finalRoundDeclarerId: "bot2", isFinalRound: true }));
    expect(bot[0]!.botIds).toEqual(["bot2"]);
    expect(bot[0]!.lines).toContain("say_mine");
  });

  it("bot que teve a carta trocada reclama; quem trocou não", () => {
    const swap = { count: 1, player1Id: "ana", player1CardIndex: 0, player1CardId: "a", player2Id: "bot1", player2CardIndex: 1, player2CardId: "b" };
    const moments = chatMoments(state(), state({ lastSwap: swap }));
    expect(moments[0]!.botIds).toEqual(["bot1"]);
    // A vez era do bot1: ele mesmo trocou, ninguém reclama
    expect(chatMoments(state({ currentPlayerIndex: 1 }), state({ lastSwap: { ...swap, player1Id: "bot1", player2Id: "ana" } }))).toEqual([]);
  });

  it("respeita a sorte e o intervalo de quem chama", () => {
    const end = state({ winnerId: "bot1" });
    expect(pickBotLine(state(), end, never, () => true)).toBeNull();
    // Vencedor calado pelo intervalo: quem fala é o outro bot
    expect(pickBotLine(state(), end, always, (id) => id !== "bot1")?.botId).toBe("bot2");
  });

  it("partida sem bots não tem falas", () => {
    const humans = state({ players: [p("ana", false), p("bia", false)] });
    expect(chatMoments(humans, { ...humans, winnerId: "ana" })).toEqual([]);
  });
});
