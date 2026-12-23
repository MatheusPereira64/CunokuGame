import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Card, GameState } from "@shared/schema";

const { playPenalty } = vi.hoisted(() => ({ playPenalty: vi.fn() }));
vi.mock("@/utils/audioManager", () => ({ audioManager: { playPenalty, playCardSlide: vi.fn(), playCardFlip: vi.fn() } }));
vi.mock("@/lib/haptics", () => ({ vibrate: vi.fn() }));

import { playTableAnimations } from "./gameMotion";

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
  };

  it("descarte errado toca a punição", () => {
    drawTwo("Ana tentou descartar carta errada! Compra 2 cartas.");
    expect(playPenalty).toHaveBeenCalledOnce();
  });

  it("Rainha não toca a punição: ela tem o próprio som", () => {
    drawTwo("Bia usou a Rainha em Ana");
    expect(playPenalty).not.toHaveBeenCalled();
  });
});
