import { describe, expect, it } from "vitest";
import type { GameState, Player } from "./schema";
import { BOT_EMOTES, chatMoments, pickBotLine } from "./botChat";
import { BOT_ROSTER } from "./botRoster";
import { botLineOf, isEmoteId, isTableSignal, phraseOf } from "./emotes";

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

  it("a fala própria de um bot não pode ser mandada por um jogador", () => {
    expect(botLineOf("bot_capitao-rum_hit1")).toEqual({ botId: "capitao-rum", key: "hit1" });
    expect(isTableSignal("bot_imperador_win")).toBe(false);
    for (const bad of ["bot_mimi", "bot_mimi_nada", "bot__win", "say_gg"]) expect(botLineOf(bad), bad).toBeUndefined();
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
    const byAna = chatMoments(state(), state({ logs: ["ana trocou a carta 1 de ana com a carta 2 de bot1"] }));
    expect(byAna.map((m) => m.botIds)).toEqual([["bot1"]]);
    expect(byAna[0]!.own).toEqual(["hit1", "hit2"]);
    // O bot1 trocou com a ana: ele provoca, e ninguém reclama
    const byBot = chatMoments(state(), state({ logs: ["bot1 trocou a carta 1 de bot1 com a carta 2 de ana"] }));
    expect(byBot.map((m) => m.own)).toEqual([["attack1", "attack2"]]);
  });

  it("reage a cada poder, a descarte errado e a descarte fora da vez", () => {
    const who = (log: string, over: Partial<GameState> = {}) => chatMoments(state(over), state({ ...over, logs: [log] })).map((m) => m.botIds);
    expect(who("ana usou a Rainha em bot2")).toEqual([["bot2"]]);
    expect(who("bot1 usou o Vento nas cartas de bot2")).toEqual([["bot2"], ["bot1"]]);
    expect(who("ana usou o Rei para ver as cartas de bot1")).toEqual([["bot1"]]);
    expect(who("bot1 usou o Coringa para ver as cartas de todos")).toEqual([["bot2"]]);
    expect(who("ana tentou descartar carta errada! Compra 2 cartas.")).toEqual([["bot1", "bot2"]]);
    expect(who("bot1 descartou a carta 5 de hearts")).toEqual([["bot1"], ["bot2"]]);
    // Na própria vez, descartar é uma jogada comum
    expect(who("ana descartou a carta 5 de hearts")).toEqual([]);
    // Espiar a própria carta e trocar em silêncio rendem só um emote de quem jogou
    expect(who("bot1 usou habilidade para ver uma de suas cartas")).toEqual([["bot1"]]);
    expect(who("ana substituiu a carta 2 da mão")).toEqual([]);
    // Selar a própria carta não é ataque
    expect(who("bot1 selou uma carta de bot1")).toEqual([]);
  });

  it("não repete o comentário de uma jogada antiga", () => {
    const logs = ["ana usou a Rainha em bot2"];
    expect(chatMoments(state({ logs }), state({ logs: [...logs, "ana comprou uma carta do baralho"] }))).toEqual([]);
  });

  it("no começo da partida um bot cumprimenta a mesa", () => {
    const [start] = chatMoments(state({ turnPhase: "waiting" }), state());
    expect(start).toMatchObject({ botIds: ["bot1", "bot2"], own: ["start"] });
  });

  it("bot do elenco usa a fala dele; sem elenco, só emotes e frases comuns", () => {
    const emperor = { ...p("bot1", true, 2), botId: "imperador" };
    const players = [p("ana", false, 9), emperor];
    const end = state({ players, winnerId: "bot1" });
    expect(pickBotLine(state({ players }), end, always, () => true)).toEqual({ botId: "bot1", signal: "bot_imperador_win" });
    const plain = pickBotLine(state(), state({ winnerId: "bot1" }), always, () => true);
    expect(isTableSignal(plain!.signal)).toBe(true);
  });

  it("todo bot do elenco tem emotes preferidos que existem", () => {
    expect(Object.keys(BOT_EMOTES).sort()).toEqual(BOT_ROSTER.map((b) => b.id).sort());
    expect(Object.values(BOT_EMOTES).flatMap((e) => Object.values(e)).every(isEmoteId)).toBe(true);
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
