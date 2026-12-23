/**
 * Sons originais dos poderes, gerados na hora (nenhum arquivo para baixar).
 * Recebem qualquer AudioContext, então também dá para renderizar uma amostra fora do jogo.
 */

export const POWER_SOUNDS = ["seal", "wind", "king", "joker", "queen", "alert"] as const;
export type PowerSound = (typeof POWER_SOUNDS)[number];

type Tone = { freq: number; to?: number; type?: OscillatorType; at?: number; length: number; gain: number; attack?: number };

let noiseCache: { rate: number; buffer: AudioBuffer } | null = null;

/** Um segundo de ruído, criado uma vez. O sorteio simples basta: ninguém distingue um ruído do outro. */
export function noise(ctx: BaseAudioContext): AudioBuffer {
  if (noiseCache?.rate === ctx.sampleRate) return noiseCache.buffer;
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 20251;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    data[i] = seed / 2147483648 - 1;
  }
  noiseCache = { rate: ctx.sampleRate, buffer };
  return buffer;
}

function envelope(ctx: BaseAudioContext, out: AudioNode, start: number, length: number, peak: number, attack: number): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  gain.connect(out);
  return gain;
}

function tone(ctx: BaseAudioContext, out: AudioNode, t0: number, { freq, to, type = "sine", at = 0, length, gain, attack = 0.004 }: Tone) {
  const start = t0 + at;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, start + length * 0.6);
  osc.connect(envelope(ctx, out, start, length, gain, attack));
  osc.start(start);
  osc.stop(start + length + 0.02);
}

/** Ruído filtrado: `sweep` são as frequências por onde o filtro passa, espaçadas por igual. */
function hiss(
  ctx: BaseAudioContext,
  out: AudioNode,
  t0: number,
  o: { type: BiquadFilterType; sweep: number[]; q?: number; at?: number; length: number; gain: number; attack?: number },
) {
  const start = t0 + (o.at ?? 0);
  const source = ctx.createBufferSource();
  source.buffer = noise(ctx);
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = o.type;
  filter.Q.value = o.q ?? 0.8;
  o.sweep.forEach((freq, i) => {
    if (i === 0) filter.frequency.setValueAtTime(freq, start);
    else filter.frequency.exponentialRampToValueAtTime(freq, start + (o.length * i) / (o.sweep.length - 1));
  });
  source.connect(filter).connect(envelope(ctx, out, start, o.length, o.gain, o.attack ?? 0.004));
  source.start(start);
  source.stop(start + o.length + 0.02);
}

const PLAYERS: Record<PowerSound, (ctx: BaseAudioContext, out: AudioNode, t: number) => void> = {
  /** Carimbo de madeira batendo na carta. */
  seal(ctx, out, t) {
    hiss(ctx, out, t, { type: "bandpass", sweep: [1800, 2600], length: 0.09, gain: 0.12, attack: 0.05 });
    tone(ctx, out, t, { freq: 210, to: 72, at: 0.1, length: 0.3, gain: 0.95, attack: 0.002 });
    tone(ctx, out, t, { freq: 640, to: 420, type: "triangle", at: 0.1, length: 0.09, gain: 0.4, attack: 0.001 });
    hiss(ctx, out, t, { type: "lowpass", sweep: [1500, 300], at: 0.1, length: 0.12, gain: 0.7, attack: 0.001 });
  },
  /** Rajada que cresce e passa. */
  wind(ctx, out, t) {
    hiss(ctx, out, t, { type: "bandpass", sweep: [380, 1500, 520], q: 1.6, length: 1.05, gain: 1, attack: 0.42 });
    hiss(ctx, out, t, { type: "bandpass", sweep: [900, 3200, 1300], q: 2.4, at: 0.12, length: 0.8, gain: 0.45, attack: 0.3 });
    tone(ctx, out, t, { freq: 520, to: 780, at: 0.1, length: 0.8, gain: 0.07, attack: 0.35 });
  },
  /** Gongo curto e uma quinta aberta. */
  king(ctx, out, t) {
    [[1, 0.6], [1.48, 0.26], [2.09, 0.2], [2.94, 0.1]].forEach(([ratio, gain]) =>
      tone(ctx, out, t, { freq: 146.83 * ratio!, length: 1.15, gain: gain!, attack: 0.008 }),
    );
    tone(ctx, out, t, { freq: 293.66, type: "triangle", at: 0.09, length: 0.75, gain: 0.34, attack: 0.02 });
    tone(ctx, out, t, { freq: 440, type: "triangle", at: 0.2, length: 0.8, gain: 0.32, attack: 0.02 });
  },
  /** Guizos subindo, com a última nota fora do lugar. */
  joker(ctx, out, t) {
    [587.33, 698.46, 880, 1046.5, 1174.66, 1661.22].forEach((freq, i) => {
      tone(ctx, out, t, { freq, type: "triangle", at: i * 0.075, length: 0.42, gain: 0.42 });
      tone(ctx, out, t, { freq: freq * 2.76, at: i * 0.075, length: 0.2, gain: 0.1 });
    });
  },
  /** Duas cartas entregues com desdém: dois estalos e uma terça que desce. */
  queen(ctx, out, t) {
    [0, 0.16].forEach((at, i) => {
      hiss(ctx, out, t, { type: "bandpass", sweep: [3000, 1700], at, length: 0.13, gain: 0.55, attack: 0.012 });
      tone(ctx, out, t, { freq: i ? 523.25 : 659.25, type: "triangle", at: at + 0.03, length: 0.5, gain: 0.5 });
      tone(ctx, out, t, { freq: i ? 1046.5 : 1318.5, at: at + 0.03, length: 0.24, gain: 0.14 });
    });
  },
  /** Mexeram nas suas cartas: duas notas que descem, o contrário do som da sua vez. */
  alert(ctx, out, t) {
    [587.33, 440].forEach((freq, i) => {
      tone(ctx, out, t, { freq: freq * 1.03, to: freq, type: "triangle", at: i * 0.13, length: 0.42, gain: 0.62 });
      tone(ctx, out, t, { freq: freq * 2, at: i * 0.13, length: 0.18, gain: 0.2 });
    });
  },
};

/** Volume de cada som, para nenhum sobressair dos outros efeitos da mesa. */
const LEVEL: Record<PowerSound, number> = { seal: 0.42, wind: 0.75, king: 0.42, joker: 0.46, queen: 0.42, alert: 0.42 };

export function renderPowerSound(ctx: BaseAudioContext, kind: PowerSound, volume: number, delay = 0): void {
  const master = ctx.createGain();
  master.gain.value = volume * LEVEL[kind];
  master.connect(ctx.destination);
  PLAYERS[kind](ctx, master, ctx.currentTime + delay);
}
