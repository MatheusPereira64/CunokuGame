import { afterEach, describe, expect, it, vi } from "vitest";
import { clearOwnPeeks, ownPeeksNow as current, startOwnPeek } from "./ownPeeks";

describe("espiar a própria carta", () => {
  afterEach(() => {
    clearOwnPeeks();
    vi.useRealTimers();
  });

  it("a face volta ao verso depois do tempo, mesmo com o estado da mesa trocando", () => {
    vi.useFakeTimers();
    startOwnPeek("c1", 20_000);
    expect(current().has("c1")).toBe(true);
    vi.advanceTimersByTime(19_999);
    expect(current().has("c1")).toBe(true);
    vi.advanceTimersByTime(1);
    expect(current().has("c1")).toBe(false);
  });

  it("espiar de novo recomeça a contagem", () => {
    vi.useFakeTimers();
    startOwnPeek("c1", 20_000);
    vi.advanceTimersByTime(15_000);
    startOwnPeek("c1", 20_000);
    vi.advanceTimersByTime(15_000);
    expect(current().has("c1")).toBe(true);
    vi.advanceTimersByTime(5_000);
    expect(current().has("c1")).toBe(false);
  });

  it("sair da mesa esconde tudo", () => {
    startOwnPeek("c1", 20_000);
    startOwnPeek("c2", 20_000);
    clearOwnPeeks();
    expect(current().size).toBe(0);
  });
});
