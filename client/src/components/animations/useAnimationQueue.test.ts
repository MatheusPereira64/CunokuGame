import { describe, expect, it } from "vitest";
import type { AnimationEvent, AnimationOrchestratorState } from "./types";
import { startNext } from "./useAnimationQueue";

const event = (id: string, priority?: number) => ({ id, type: "swap", data: {}, priority }) as unknown as AnimationEvent;
const idle = (...queue: AnimationEvent[]): AnimationOrchestratorState => ({ currentAnimation: null, queue, isPlaying: false });

describe("fila de animações", () => {
  it("começa pela de menor prioridade e, no empate, pela que chegou antes", () => {
    const next = startNext(idle(event("descarte", 2), event("troca", 1), event("compra", 1)));
    expect(next.currentAnimation?.id).toBe("troca");
    expect(next.queue.map((e) => e.id)).toEqual(["compra", "descarte"]);
  });

  it("chamada de novo, não apaga nem pula a que está tocando", () => {
    const playing = startNext(idle(event("troca", 1)));
    expect(startNext(playing)).toBe(playing);
    const withQueue = startNext(idle(event("troca", 1), event("descarte", 2)));
    expect(startNext(withQueue)).toBe(withQueue);
  });

  it("fila vazia fica como está", () => {
    const state = idle();
    expect(startNext(state)).toBe(state);
  });
});
