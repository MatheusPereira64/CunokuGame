import { describe, expect, it } from "vitest";
import { arcControl, stillSwapFrame, swapFrame, swapLandsAt } from "./swapMotion";

const seat = { x: 100, y: 100, width: 36, height: 52 };
const mine = { x: 500, y: 340, width: 48, height: 72 };
const orders = [0, 1] as const;

describe("troca de cartas", () => {
  it.each(orders)("a carta %i sai do lugar dela e pousa no da outra, no tamanho de lá", (order) => {
    expect(swapFrame(seat, mine, 0, order)).toMatchObject({ x: seat.x, y: seat.y, width: seat.width, scale: 1, opacity: 1 });
    const landed = swapFrame(seat, mine, swapLandsAt(order), order);
    expect(landed.x).toBeCloseTo(mine.x);
    expect(landed.y).toBeCloseTo(mine.y);
    expect(landed.width).toBeCloseTo(mine.width);
    expect(landed.scale).toBeCloseTo(1);
    expect(landed.rotate).toBeCloseTo(0);
    expect(landed.opacity).toBeCloseTo(1);
    expect(swapFrame(seat, mine, 1, order).opacity).toBe(0);
  });

  it("anda sem saltos: nenhum quadro pula mais que um pedaço do caminho", () => {
    const frames = Array.from({ length: 139 }, (_, i) => swapFrame(seat, mine, i / 138, 0));
    const length = Math.hypot(mine.x - seat.x, mine.y - seat.y);
    frames.slice(1).forEach((f, i) => {
      expect(f.travel).toBeGreaterThanOrEqual(frames[i]!.travel);
      expect(Math.hypot(f.x - frames[i]!.x, f.y - frames[i]!.y)).toBeLessThan(length * 0.07);
    });
  });

  it("a segunda sai depois da primeira", () => {
    expect(swapFrame(seat, mine, 0.25, 0).travel).toBeGreaterThan(0);
    expect(swapFrame(mine, seat, 0.25, 1).travel).toBe(0);
  });

  it("os arcos vão por lados opostos e, entre assentos do topo, um passa por baixo do outro sem sair da mesa", () => {
    const other = { ...seat, x: 700 };
    expect(arcControl(seat, other).y).toBeGreaterThan(seat.y);
    expect(arcControl(other, seat).y).toBeLessThan(seat.y);

    const limits = { top: 80, bottom: 350 };
    const [going, coming] = [arcControl(seat, other, limits), arcControl(other, seat, limits)];
    const middle = (from: typeof seat, to: typeof seat, control: typeof going) => (from.y + 2 * control.y + to.y) / 4;
    expect(middle(other, seat, coming)).toBeGreaterThan(middle(seat, other, going) + seat.height);
    for (let p = 0; p <= 1; p += 0.02) {
      const f = swapFrame(other, seat, p, 1, coming);
      expect(f.y).toBeGreaterThanOrEqual(seat.y - 8);
      expect(f.y).toBeLessThanOrEqual(limits.bottom);
    }
  });

  it("com menos movimento, a carta nunca aparece no meio do caminho", () => {
    for (let p = 0; p <= 1; p += 0.02) {
      const f = stillSwapFrame(seat, mine, p, 0);
      expect([seat.x, mine.x]).toContain(f.x);
      expect(f.rotate).toBe(0);
    }
  });
});
