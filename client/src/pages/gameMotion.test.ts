import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Card, GameState } from "@shared/schema";

const { playPenalty } = vi.hoisted(() => ({ playPenalty: vi.fn() }));
vi.mock("@/utils/audioManager", () => ({ audioManager: { playPenalty, playCardSlide: vi.fn(), playCardFlip: vi.fn() } }));
vi.mock("@/lib/haptics", () => ({ vibrate: vi.fn() }));

import { pendingTableHolds, playTableAnimations } from "./gameMotion";

const card = (id: string) => ({ id, rank: "5", suit: "hearts" }) as Card;
const table = (hand: string[], logs: string[]) =>
  ({
    players: [
      { id: "ana", name: "Ana", hand: hand.map(card) },
      { id: "bia", name: "Bia", hand: [card("b1")] },
    ],
    discardPile: [],
    currentPlayerIndex: 1,
    turnPhase: "draw",
    logs,
  }) as unknown as GameState;

describe("som das duas cartas compradas", () => {
  beforeEach(() => playPenalty.mockClear());

  const drawTwo = (line: string) => {
    const animatePenalty = vi.fn();
    const api = { animateDraw: vi.fn(), animateDiscard: vi.fn(), animateReplace: vi.fn(), animateDeal: vi.fn(), animatePenalty };
    playTableAnimations(table(["a1"], []), table(["a1", "a2", "a3"], [line]), "bia", new Set(), api);
    expect(animatePenalty).toHaveBeenCalledOnce();
    return animatePenalty.mock.calls[0]!;
  };

  it("descarte errado toca a punição", () => {
    const [, , , fromQueen] = drawTwo("Ana tentou descartar carta errada! Compra 2 cartas.");
    expect(playPenalty).toHaveBeenCalledOnce();
    expect(fromQueen).toBe(false);
  });

  it("Rainha não toca a punição: ela tem o próprio som", () => {
    const [, , , fromQueen] = drawTwo("Bia usou a Rainha em Ana");
    expect(playPenalty).not.toHaveBeenCalled();
    // As duas cartas esperam a Rainha cair: na frente, atrasavam o som em mais de um segundo
    expect(fromQueen).toBe(true);
  });

  it("os lugares das duas cartas da Rainha ficam vazios até elas chegarem", () => {
    const queen = card("q1");
    const before = { ...table(["a1"], []), drawnCard: queen } as GameState;
    const after = { ...table(["a1", "a2", "a3"], ["Bia usou a Rainha em Ana"]), drawnCard: null, discardPile: [queen] } as unknown as GameState;
    expect(pendingTableHolds(before, after)).toEqual({ pileCardIds: ["q1"], slots: ["ana_1", "ana_2"] });
  });
});
