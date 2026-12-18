import { describe, expect, it } from "vitest";
import type { Card, GameState, Player } from "./schema";
import { BOT_ROSTER } from "./botRoster";
import { BOT_PERSONALITIES, decideRosterFinish, decideRosterTurn, personalityAt } from "./botPersonality";
import { decideBotTurn } from "./botBrain";

const card = (id: string, rank: Card["rank"], value: number): Card => ({ id, rank, value, suit: "hearts", isFaceUp: false });

function player(id: string, values: number[], known: number[], botId?: string): Player {
  return {
    id,
    name: id,
    isBot: id !== "ana",
    isConnected: true,
    hand: values.map((v, i) => card(`${id}-${i}`, "5", v)),
    score: 0,
    knownCards: Object.fromEntries(known.map((i) => [String(i), true])),
    ...(botId ? { botId } : {}),
  };
}

function table(botId: string | undefined, drawn: Card | null, patch: Partial<GameState> = {}, hand: [number[], number[]] = [[5, 5, 5, 5], []]): GameState {
  return {
    deck: [card("d1", "2", 2)],
    discardPile: [card("t1", "9", 9)],
    players: [player("ana", [6, 6, 6, 6], [0]), player("bot", hand[0], hand[1], botId)],
    currentPlayerIndex: 1,
    turnPhase: drawn ? "action" : "draw",
    drawnCard: drawn,
    drawnFromDiscard: false,
    round: 6,
    winnerId: null,
    logs: [],
    ...patch,
  };
}

/** Quantas vezes a jogada acontece em várias partidas diferentes. */
function rate(check: (seed: string) => boolean, tries = 400): number {
  let hits = 0;
  for (let i = 0; i < tries; i++) if (check(`seed-${i}`)) hits++;
  return hits / tries;
}

const usesPower = (botId: string | undefined, drawn: Card, hand?: [number[], number[]], level: "easy" | "medium" | "hard" = "medium") =>
  rate((seed) => decideRosterTurn(table(botId, drawn, { seed }, hand), 1, level).type === "use_ability");

describe("personalidade dos bots", () => {
  it("todo bot do elenco tem um jeito próprio, sem repetir", () => {
    for (const bot of BOT_ROSTER) expect(BOT_PERSONALITIES[bot.id], bot.id).toBeDefined();
    const styles = BOT_ROSTER.map((bot) => JSON.stringify(BOT_PERSONALITIES[bot.id]));
    expect(new Set(styles).size).toBe(BOT_ROSTER.length);
    expect(Object.keys(BOT_PERSONALITIES)).toHaveLength(BOT_ROSTER.length);
  });

  it("Kage espia o rival; um bot sem esse gosto não usa o 5 no médio", () => {
    const five = card("x", "5", 5);
    expect(usesPower("kage", five)).toBeGreaterThan(0.95);
    expect(usesPower("bambu", five)).toBe(0);
    expect(decideRosterTurn(table("kage", five, { seed: "a" }), 1, "medium")).toMatchObject({ ability: "peek_opponent", targetPlayerId: "ana" });
  });

  it("no fácil o bot ainda esquece dos poderes", () => {
    const easy = usesPower("kage", card("x", "5", 5), undefined, "easy");
    expect(easy).toBeGreaterThan(0.3);
    expect(easy).toBeLessThan(0.7);
  });

  it("Capitão Rum aposta no escuro; Bambu descarta", () => {
    const keeps = (botId: string) => rate((seed) => decideRosterTurn(table(botId, card("x", "5", 5), { seed }), 1, "medium").type === "replace_card");
    expect(keeps("capitao-rum")).toBeGreaterThan(0.4);
    expect(keeps("bambu")).toBe(0);
  });

  it("A Rainha declara Cunoku mais cedo que Bambu com a mesma mão", () => {
    const hand: [number[], number[]] = [[2, 2, 3, 2], [0, 1, 2, 3]];
    const declares = (botId: string) => rate((seed) => decideRosterFinish(table(botId, null, { seed }, hand), 1, "hard"));
    expect(declares("rainha")).toBeGreaterThan(declares("bambu"));
  });

  it("ninguém declara antes da rodada permitida", () => {
    expect(decideRosterFinish(table("rainha", null, { round: 4 }, [[0, 0, 0, 0], [0, 1, 2, 3]]), 1, "hard")).toBe(false);
  });

  it("Floco sela a melhor carta que conhece", () => {
    const hand: [number[], number[]] = [[6, 1, 6, 6], [1]];
    const seals = rate((seed) => {
      const action = decideRosterTurn(table("floco", card("x", "4", 4), { seed }, hand), 1, "medium");
      if (action.type === "use_ability") expect(action).toMatchObject({ ability: "seal", targetPlayerId: "bot", targetCardIndex: 1 });
      return action.type === "use_ability";
    });
    expect(seals).toBeGreaterThan(0.4);
  });

  it("troca muito boa vale mais que o poder preferido", () => {
    const state = table("kage", card("x", "5", 5), { seed: "a" }, [[12, 5, 5, 5], [0]]);
    expect(decideRosterTurn(state, 1, "hard")).toEqual({ type: "replace_card", handIndex: 0 });
  });

  it("não usa poder desligado na sala nem decide sozinho no meio do Valete", () => {
    const off = { powersOff: ["peekOpponent"] } as unknown as GameState["rules"];
    expect(rate((seed) => decideRosterTurn(table("kage", card("x", "5", 5), { seed, rules: off }), 1, "medium").type === "use_ability")).toBe(0);
    const forced = table("kage", card("x", "5", 5), { seed: "a", forcedReplace: true });
    expect(decideRosterTurn(forced, 1, "medium")).toEqual(decideBotTurn(forced, 1, "medium"));
  });

  it("bot sem elenco (sala antiga, Reflexo) joga só pela dificuldade", () => {
    const state = table(undefined, card("x", "5", 5), { seed: "a" });
    expect(personalityAt(state, 1)).toBeNull();
    expect(decideRosterTurn(state, 1, "hard")).toEqual(decideBotTurn(state, 1, "hard"));
  });

  it("no desafio diário a mesma mesa dá sempre a mesma jogada", () => {
    const state = table("capitao-rum", card("x", "5", 5), { seed: "dia" });
    expect(decideRosterTurn(state, 1, "medium")).toEqual(decideRosterTurn(state, 1, "medium"));
  });
});
