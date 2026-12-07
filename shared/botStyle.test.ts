import { describe, expect, it } from "vitest";
import type { Card, GameAction, GameState, Player } from "./schema";
import {
  DEFAULT_STYLE,
  EMPTY_STYLE_STATS,
  decideStyledFinish,
  decideStyledTurn,
  recordStyleAction,
  recordStyleGame,
  styleFromStats,
  styleIsReady,
  type PlayStyle,
} from "./botStyle";

function card(rank: Card["rank"], value: number, id: string): Card {
  return { id, suit: "spades", rank, value, isFaceUp: false };
}

function player(id: string, values: number[], known: number[]): Player {
  return {
    id,
    name: id,
    isBot: id !== "me",
    isConnected: true,
    hand: values.map((v, i) => card("5", v, `${id}-${i}`)),
    score: 0,
    knownCards: Object.fromEntries(known.map((i) => [String(i), true])),
  };
}

function table(drawn: Card | null, patch: Partial<GameState> = {}, first: Player = player("me", [5, 5, 5, 5], [])): GameState {
  return {
    deck: [],
    discardPile: [],
    players: [first, player("rival", [9, 9, 9, 9], [])],
    currentPlayerIndex: 0,
    turnPhase: drawn ? "action" : "draw",
    drawnCard: drawn,
    drawnFromDiscard: false,
    round: 6,
    winnerId: null,
    logs: [],
    ...patch,
  };
}

const record = (s: GameState, action: GameAction) => recordStyleAction(EMPTY_STYLE_STATS, s, "me", action);

describe("recordStyleAction", () => {
  it("conta o poder usado e o recusado", () => {
    const queen = table(card("Q", 12, "q"));
    const used = record(queen, { type: "use_ability", ability: "queen", targetPlayerId: "rival" });
    expect(used).toMatchObject({ powerChances: 1, powersUsed: 1, plainDraws: 0 });
    const declined = record(queen, { type: "discard_drawn" });
    expect(declined).toMatchObject({ powerChances: 1, powersUsed: 0, plainDraws: 1, kept: 0 });
  });

  it("conta a carta guardada com o valor dela", () => {
    const stats = record(table(card("3", 3, "c")), { type: "replace_card", handIndex: 0 });
    // Toda carta tem poder (o 3 sela): guardar é também deixar o poder passar
    expect(stats).toMatchObject({ powerChances: 1, powersUsed: 0, plainDraws: 1, kept: 1, keptValueSum: 3 });
  });

  it("poder desligado na sala não conta como chance de poder", () => {
    const off = table(card("Q", 12, "q"), { rules: { turnSeconds: 0, finalRounds: 3, powersOff: ["queen"], tournamentTarget: 0 } as GameState["rules"] });
    expect(record(off, { type: "discard_drawn" })).toMatchObject({ powerChances: 0, plainDraws: 1 });
  });

  it("guarda a rodada em que declara", () => {
    expect(record(table(null, { round: 7 }), { type: "declare_finish" })).toMatchObject({ declares: 1, declareRoundSum: 7 });
  });

  it("ignora jogadas obrigatórias e a vez dos outros", () => {
    const forced = table(card("4", 4, "c"), { forcedReplace: true });
    expect(record(forced, { type: "replace_card", handIndex: 0 })).toBe(EMPTY_STYLE_STATS);
    const notMine = table(card("4", 4, "c"), { currentPlayerIndex: 1 });
    expect(record(notMine, { type: "discard_drawn" })).toBe(EMPTY_STYLE_STATS);
  });
});

describe("styleFromStats", () => {
  it("sem jogadas fica no padrão", () => {
    expect(styleFromStats(EMPTY_STYLE_STATS)).toEqual(DEFAULT_STYLE);
    expect(styleIsReady(EMPTY_STYLE_STATS)).toBe(false);
  });

  it("com muitas jogadas segue o jogador", () => {
    const stats = { ...EMPTY_STYLE_STATS, powerChances: 40, powersUsed: 4, plainDraws: 40, kept: 36, keptValueSum: 36 * 5, games: 20, declares: 2, declareRoundSum: 18 };
    const style = styleFromStats(stats);
    expect(styleIsReady(stats)).toBe(true);
    expect(style.powerRate).toBeCloseTo(0.1);
    expect(style.keepRate).toBeCloseTo(0.9);
    expect(style.keepMaxValue).toBe(6);
    expect(style.declareRound).toBe(9);
    expect(style.declareRate).toBeCloseTo(0.1);
  });

  it("conta as partidas", () => {
    expect(recordStyleGame(EMPTY_STYLE_STATS).games).toBe(1);
  });
});

describe("decideStyledTurn", () => {
  const noPowers: PlayStyle = { ...DEFAULT_STYLE, powerRate: 0, keepRate: 0 };
  const allPowers: PlayStyle = { ...DEFAULT_STYLE, powerRate: 1, keepRate: 0 };

  it("quem nunca usa poderes tem um Reflexo que deixa a Rainha passar", () => {
    const s = table(card("Q", 12, "q"), {}, player("bot", [5, 5, 5, 5], []));
    expect(decideStyledTurn(s, 0, allPowers)).toMatchObject({ type: "use_ability", ability: "queen" });
    expect(decideStyledTurn(s, 0, noPowers).type).not.toBe("use_ability");
  });

  it("quem guarda cartas médias tem um Reflexo que guarda também", () => {
    const s = table(card("5", 5, "c"), {}, player("bot", [5, 5, 5, 5], []));
    const keeper: PlayStyle = { ...DEFAULT_STYLE, keepRate: 1, keepMaxValue: 6, powerRate: 0 };
    expect(decideStyledTurn(s, 0, keeper)).toEqual({ type: "replace_card", handIndex: 0 });
    expect(decideStyledTurn(s, 0, noPowers)).toEqual({ type: "discard_drawn" });
  });

  it("compra normalmente fora da fase de ação", () => {
    expect(decideStyledTurn(table(null, {}, player("bot", [5, 5, 5, 5], [])), 0, noPowers)).toEqual({ type: "draw_deck" });
  });
});

describe("decideStyledFinish", () => {
  const zeroHand = player("bot", [0, 0, 0, 0], [0, 1, 2, 3]);
  const lowHand = player("bot", [1, 1, 1, 1], [0, 1, 2, 3]);

  it("antes da rodada de costume, só declara com a mão zerada", () => {
    const style: PlayStyle = { ...DEFAULT_STYLE, declareRound: 9 };
    expect(decideStyledFinish(table(null, { round: 6 }, lowHand), 0, style)).toBe(false);
    expect(decideStyledFinish(table(null, { round: 6 }, zeroHand), 0, style)).toBe(true);
  });

  it("depois da rodada de costume, declara com a mão boa", () => {
    const style: PlayStyle = { ...DEFAULT_STYLE, declareRound: 5, declareRate: 0.8 };
    let yes = 0;
    for (let i = 0; i < 100; i++) if (decideStyledFinish(table(null, { round: 6 }, lowHand), 0, style)) yes++;
    expect(yes).toBeGreaterThan(80);
  });
});
