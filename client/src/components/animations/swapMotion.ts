import type { Position } from "./types";

/** Carta na mesa: centro e tamanho na tela. */
export interface CardBox extends Position {
  width: number;
  height: number;
}

/**
 * Tempos de cada carta, em fração da animação inteira. A segunda sai um pouco depois da primeira:
 * com as duas partindo juntas, o olho não conseguia seguir nenhuma.
 */
const LIFT = 0.16;
const TRAVEL = 0.46;
const SETTLE = 0.1;
export const SWAP_STAGGER = 0.14;
/** Instante em que a carta voadora está no lugar e a de verdade aparece. */
export const swapLandsAt = (order: 0 | 1) => LIFT + TRAVEL + SETTLE + order * SWAP_STAGGER;
const FADE = 0.06;
/** Instante em que a carta `order` deixa o lugar dela vazio. */
export const swapLeavesAt = (order: 0 | 1, still: boolean) => (still ? 0.25 : LIFT + order * SWAP_STAGGER);

const LIFT_SCALE = 1.14;
const TILT_DEGREES = 6;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * Ponto de controle do arco. Quem vai e quem volta fazem arcos de lados opostos, então as cartas não se cobrem.
 * Entre dois assentos do topo, um dos arcos passaria por cima da barra e sairia da tela: ele desce pelo lado
 * da mesa também, com o dobro da curva, e passa por baixo do outro. `limits` são o topo e a base da mesa.
 */
export function arcControl(from: Position, to: Position, limits?: { top: number; bottom: number }): Position {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const bend = Math.min(length * 0.32, 170);
  const control = (amount: number) => ({
    x: (from.x + to.x) / 2 - (dy / length) * amount,
    y: (from.y + to.y) / 2 + (dx / length) * amount,
  });
  if (!limits) return control(bend);
  // No meio do arco, y = (de + 2 × controle + para) / 4
  const middleY = (c: Position) => (from.y + 2 * c.y + to.y) / 4;
  const chosen = middleY(control(bend)) < limits.top ? control(-2 * bend) : control(bend);
  return { x: chosen.x, y: Math.min(chosen.y, (4 * limits.bottom - from.y - to.y) / 2) };
}

export interface SwapFrame extends Position {
  /** Tamanho em relação à carta de origem */
  width: number;
  scale: number;
  rotate: number;
  opacity: number;
  /** 0 na mesa, 1 no alto: controla a sombra */
  air: number;
  /** Andamento do voo, de 0 a 1 */
  travel: number;
  /** Tamanho do rastro atrás da carta, em fração do arco: cresce com a velocidade e some na chegada */
  tail: number;
  control: Position;
}

/** Onde está o centro da carta que vai de `from` para `to`, no instante `progress` (0 a 1). */
export function swapFrame(from: CardBox, to: CardBox, progress: number, order: 0 | 1, control = arcControl(from, to)): SwapFrame {
  const p = progress - order * SWAP_STAGGER;
  const lift = easeOut(clamp01(p / LIFT));
  const travel = easeInOut(clamp01((p - LIFT) / TRAVEL));
  const settle = easeInOut(clamp01((p - LIFT - TRAVEL) / SETTLE));
  const air = lift * (1 - settle);

  const at = (a: number, c: number, b: number) => (1 - travel) ** 2 * a + 2 * (1 - travel) * travel * c + travel ** 2 * b;
  const landed = swapLandsAt(order);

  return {
    x: at(from.x, control.x, to.x),
    y: at(from.y, control.y, to.y) - 8 * air,
    width: lerp(from.width, to.width, travel),
    scale: 1 + (LIFT_SCALE - 1) * air,
    rotate: Math.sin(Math.PI * travel) * TILT_DEGREES * (to.x >= from.x ? 1 : -1),
    // A de verdade já está embaixo quando esta some
    opacity: 1 - clamp01((progress - landed) / FADE),
    air,
    travel,
    tail: 0.42 * Math.sin(Math.PI * travel),
    control,
  };
}

/** Menos movimento: a carta some de um lugar e aparece no outro, sem voar. */
export function stillSwapFrame(from: CardBox, to: CardBox, progress: number, order: 0 | 1): SwapFrame {
  const arrived = progress >= 0.45;
  const box = arrived ? to : from;
  const fade = arrived ? clamp01((progress - 0.45) / 0.15) : 1 - clamp01((progress - 0.25) / 0.15);
  const gone = 1 - clamp01((progress - swapLandsAt(order)) / FADE);
  return { x: box.x, y: box.y, width: box.width, scale: 1, rotate: 0, opacity: fade * gone, air: 0, travel: arrived ? 1 : 0, tail: 0, control: from };
}
