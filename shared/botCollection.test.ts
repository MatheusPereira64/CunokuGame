import { describe, expect, it } from "vitest";
import type { GameState, Player } from "./schema";
import { DEFAULT_RULES } from "./roomRules";
import { ALBUM_BOTS, applyMatchToCollection, beatenCount, collectionFeats, type BotCollection } from "./botCollection";

const p = (id: string, score: number, botId?: string): Player => ({
  id, name: id, isBot: !!botId, isConnected: true, hand: [], score, knownCards: {}, ...(botId ? { botId } : {}),
});

const ended = (players: Player[], winnerId: string | null, over: Partial<GameState> = {}): GameState => ({
  deck: [], discardPile: [], players, currentPlayerIndex: 0, turnPhase: "finished", drawnCard: null,
  drawnFromDiscard: false, round: 8, winnerId, logs: [], ...over,
});

const all = (n = 1): BotCollection => Object.fromEntries(ALBUM_BOTS.map((b) => [b.id, { met: n, beaten: n }]));

describe("álbum de bots", () => {
  it("anota quem enfrentou e quem venceu pela primeira vez", () => {
    const players = [p("ana", 2), p("b1", 9, "mimi"), p("b2", 8, "kage")];
    const first = applyMatchToCollection({}, ended(players, "ana"), "ana");
    expect(first.next).toEqual({ mimi: { met: 1, beaten: 1 }, kage: { met: 1, beaten: 1 } });
    expect(first.firstWins).toEqual(["mimi", "kage"]);
    expect(applyMatchToCollection(first.next, ended(players, "ana"), "ana").firstWins).toEqual([]);
  });

  it("derrota conta como encontro, não como vitória", () => {
    const { next, firstWins } = applyMatchToCollection({}, ended([p("ana", 9), p("b1", 2, "zyx")], "b1"), "ana");
    expect(next).toEqual({ zyx: { met: 1, beaten: 0 } });
    expect(firstWins).toEqual([]);
    expect(collectionFeats(next)).toEqual([]);
  });

  it("em dupla, o bot parceiro não é um rival", () => {
    const players = [p("ana", 1), p("b1", 9, "mimi"), p("b2", 1, "zyx"), p("b3", 9, "rubi")];
    const { next } = applyMatchToCollection({}, ended(players, "ana", { rules: { ...DEFAULT_RULES, teams: true }, winningTeam: 0 }), "ana");
    expect(Object.keys(next)).toEqual(["mimi", "rubi"]);
  });

  it("partida em andamento, sem bots ou de quem só assiste não muda nada", () => {
    const players = [p("ana", 2), p("b1", 9, "mimi")];
    const prev: BotCollection = {};
    expect(applyMatchToCollection(prev, ended(players, null), "ana").next).toBe(prev);
    expect(applyMatchToCollection(prev, ended(players, "ana"), "outro").next).toBe(prev);
    expect(applyMatchToCollection(prev, ended([p("ana", 1), p("bia", 2)], "ana"), "ana").next).toEqual({});
  });

  it("prêmios: um lendário, o Floco e o álbum completo", () => {
    expect(collectionFeats({ rainha: { met: 3, beaten: 1 } })).toEqual(["legend_slayer"]);
    expect(collectionFeats({ floco: { met: 1, beaten: 1 } })).toEqual(["snow_day"]);
    expect(beatenCount(all())).toBe(20);
    // O Floco é um bônus: não precisa dele para completar
    expect(collectionFeats(all())).toEqual(["legend_slayer", "full_album"]);
    const { bingo: _bingo, ...missing } = all();
    expect(collectionFeats(missing)).not.toContain("full_album");
  });
});
