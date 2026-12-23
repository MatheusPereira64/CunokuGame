import { noise } from "./powerSounds";

/**
 * Sons de fliperama do Cunoku, gerados na hora (nenhum arquivo para baixar). Composição própria.
 * Recebem qualquer AudioContext, então também dá para renderizar uma amostra fora do jogo.
 */

export const ARCADE_SOUNDS = ["happy", "sad", "strong", "phrase", "button", "album"] as const;
export type ArcadeSound = (typeof ARCADE_SOUNDS)[number];

type Ctx = BaseAudioContext;
type Voice = {
  /** Nota em número MIDI; `from` desliza até ela no ataque e `to` sai dela até o fim. */
  note: number;
  from?: number;
  to?: number;
  type?: OscillatorType;
  /** Um oscilador para cada valor, em centésimos de semitom. */
  detune?: number[];
  length: number;
  gain: number;
  attack?: number;
  hold?: number;
  /** O filtro vai de `cut` a `cutTo` durante a nota. */
  cut?: number;
  cutTo?: number;
  q?: number;
  vibrato?: number;
};

const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);
const DRIVE = 1.4;
let curve: Float32Array | null = null;

function driveCurve(): Float32Array {
  curve ??= Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * DRIVE) / Math.tanh(DRIVE));
  return curve;
}

/** Saída com leve saturação e, se `echo` for maior que zero, duas repetições curtas. */
function cabinet(ctx: Ctx, out: AudioNode, echo = 0, time = 0.11): AudioNode {
  const input = ctx.createGain();
  input.gain.value = 0.42;
  const shaper = ctx.createWaveShaper();
  shaper.curve = driveCurve();
  shaper.oversample = "2x";
  input.connect(shaper).connect(out);
  // Sem realimentação: um laço de eco ficaria processando para sempre
  for (const repeat of echo > 0 ? [1, 2] : []) {
    const delay = ctx.createDelay(0.5);
    delay.delayTime.value = time * repeat;
    const thin = ctx.createBiquadFilter();
    thin.type = "highpass";
    thin.frequency.value = 500;
    const level = ctx.createGain();
    level.gain.value = echo ** repeat;
    input.connect(delay).connect(thin).connect(level).connect(shaper);
  }
  return input;
}

function envelope(ctx: Ctx, out: AudioNode, t: number, length: number, peak: number, attack: number, hold = 0): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + attack);
  if (hold > 0) gain.gain.setValueAtTime(peak, t + attack + hold);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  gain.connect(out);
  return gain;
}

function synth(ctx: Ctx, out: AudioNode, t: number, v: Voice): void {
  const { type = "square", detune = [0], cut = 5200, cutTo = 900, q = 1, vibrato = 0 } = v;
  const end = t + v.length;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = q;
  filter.frequency.setValueAtTime(cut, t);
  filter.frequency.exponentialRampToValueAtTime(cutTo, end);
  filter.connect(envelope(ctx, out, t, v.length, v.gain / Math.sqrt(detune.length), v.attack ?? 0.004, v.hold));
  for (const cents of detune) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.detune.value = cents;
    osc.frequency.setValueAtTime(hz(v.from ?? v.note), t);
    if (v.from !== undefined) osc.frequency.exponentialRampToValueAtTime(hz(v.note), t + 0.035);
    if (v.to !== undefined) osc.frequency.exponentialRampToValueAtTime(hz(v.to), end);
    if (vibrato > 0) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 7;
      const depth = ctx.createGain();
      depth.gain.value = vibrato;
      lfo.connect(depth).connect(osc.detune);
      lfo.start(t);
      lfo.stop(end);
    }
    osc.connect(filter);
    osc.start(t);
    osc.stop(end + 0.02);
  }
}

const lead = (ctx: Ctx, out: AudioNode, t: number, note: number, length: number, gain: number) =>
  synth(ctx, out, t, { note, from: note - 2, detune: [-6, 6], length, gain, hold: length * 0.45 });

function brass(ctx: Ctx, out: AudioNode, t: number, notes: number[], length: number, gain: number): void {
  for (const note of notes) {
    synth(ctx, out, t, {
      note, type: "sawtooth", detune: [-11, 0, 11], length, gain: gain / Math.sqrt(notes.length),
      attack: 0.012, hold: length * 0.35, cut: 6500, cutTo: 700, q: 2,
    });
  }
}

const bass = (ctx: Ctx, out: AudioNode, t: number, note: number, length: number, gain: number) =>
  synth(ctx, out, t, { note, type: "sawtooth", detune: [0, 8], length, gain, hold: length * 0.4, cut: 1800, cutTo: 250, q: 5 });

type Hiss = { type: BiquadFilterType; freq: number; to?: number; length: number; gain: number; q?: number };

function hiss(ctx: Ctx, out: AudioNode, t: number, h: Hiss): void {
  const source = ctx.createBufferSource();
  source.buffer = noise(ctx);
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = h.type;
  filter.Q.value = h.q ?? 0.8;
  filter.frequency.setValueAtTime(h.freq, t);
  if (h.to) filter.frequency.exponentialRampToValueAtTime(h.to, t + h.length);
  source.connect(filter).connect(envelope(ctx, out, t, h.length, h.gain, 0.001));
  source.start(t);
  source.stop(t + h.length + 0.02);
}

function drop(ctx: Ctx, out: AudioNode, t: number, from: number, to: number, length: number, gain: number, type: OscillatorType = "sine"): void {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + length * 0.5);
  osc.connect(envelope(ctx, out, t, length, gain, 0.002));
  osc.start(t);
  osc.stop(t + length + 0.02);
}

function kick(ctx: Ctx, out: AudioNode, t: number, gain: number): void {
  drop(ctx, out, t, 210, 52, 0.24, gain);
  hiss(ctx, out, t, { type: "highpass", freq: 2500, length: 0.015, gain: gain * 0.3 });
}

function snare(ctx: Ctx, out: AudioNode, t: number, gain: number): void {
  drop(ctx, out, t, 260, 170, 0.11, gain * 0.7, "triangle");
  hiss(ctx, out, t, { type: "bandpass", freq: 2600, to: 1900, length: 0.15, gain, q: 0.6 });
}

function clap(ctx: Ctx, out: AudioNode, t: number, gain: number): void {
  [0, 0.012, 0.024].forEach((at, i) => hiss(ctx, out, t + at, { type: "bandpass", freq: 1500, to: 1300, length: i === 2 ? 0.16 : 0.03, gain, q: 1.1 }));
}

const hat = (ctx: Ctx, out: AudioNode, t: number, gain: number) => hiss(ctx, out, t, { type: "highpass", freq: 7500, length: 0.04, gain });

const PLAYERS: Record<ArcadeSound, (ctx: Ctx, out: AudioNode, t: number) => void> = {
  /** Reação feliz: três notas subindo. */
  happy(ctx, out, t) {
    const bus = cabinet(ctx, out, 0.15, 0.08);
    [72, 76, 81].forEach((note, i) => lead(ctx, bus, t + i * 0.065, note, i === 2 ? 0.2 : 0.07, 0.34));
    clap(ctx, bus, t + 0.13, 0.25);
  },
  /** Reação triste: três notas murchando. */
  sad(ctx, out, t) {
    const bus = cabinet(ctx, out, 0.1);
    [64, 63, 62].forEach((note, i) => {
      const last = i === 2;
      synth(ctx, bus, t + i * 0.15, {
        note, to: last ? 57 : note - 0.6, type: "sawtooth", detune: [-8, 8], length: last ? 0.45 : 0.15, gain: 0.38,
        attack: 0.02, hold: last ? 0.2 : 0.07, cut: 700, cutTo: 2200, q: 5, vibrato: last ? 45 : 0,
      });
    });
  },
  /** Reação forte: uma pancada. */
  strong(ctx, out, t) {
    const bus = cabinet(ctx, out);
    kick(ctx, bus, t, 1);
    snare(ctx, bus, t, 0.45);
    synth(ctx, bus, t, { note: 57, to: 36, type: "sawtooth", detune: [-14, 0, 14], length: 0.3, gain: 0.45, hold: 0.08, cut: 5000, cutTo: 300, q: 3 });
  },
  /** Frase pronta: três sílabas de robô. */
  phrase(ctx, out, t) {
    const bus = cabinet(ctx, out);
    [70, 75, 72].forEach((note, i) =>
      synth(ctx, bus, t + i * 0.07, { note, to: note + (i === 1 ? -2 : 2), length: 0.065, gain: 0.36, hold: 0.03, cut: 2600, cutTo: 1200, q: 4 }),
    );
  },
  /** Toque num botão: um clique seco. */
  button(ctx, out, t) {
    const bus = cabinet(ctx, out);
    drop(ctx, bus, t, 620, 280, 0.06, 0.45, "triangle");
    hiss(ctx, bus, t, { type: "bandpass", freq: 3200, to: 2200, length: 0.012, gain: 0.2 });
  },
  /** Bot novo no álbum: contagem de caça-níquel e prêmio. */
  album(ctx, out, t) {
    const bus = cabinet(ctx, out, 0.2, 0.1);
    [67, 69, 72, 74, 76, 79, 81, 84].forEach((note, i) => {
      synth(ctx, bus, t + i * 0.055, { note, length: 0.06, gain: 0.3, hold: 0.025, cut: 6000, cutTo: 2500 });
      if (i % 2 === 0) hat(ctx, bus, t + i * 0.055, 0.14);
    });
    const hit = t + 0.47;
    for (let i = 0; i < 3; i++) {
      kick(ctx, bus, hit + i * 0.14, 0.7);
      brass(ctx, bus, hit + i * 0.14, i === 2 ? [60, 64, 67, 72] : [58, 62, 65], i === 2 ? 0.7 : 0.12, 0.44);
    }
    clap(ctx, bus, hit + 0.28, 0.45);
    bass(ctx, bus, hit + 0.28, 36, 0.6, 0.42);
    [88, 84, 88, 91, 96].forEach((note, i) =>
      synth(ctx, bus, hit + 0.36 + i * 0.055, { note, type: "triangle", detune: [0, 7], length: 0.2, gain: 0.14, cut: 9000, cutTo: 3000 }),
    );
  },
};

/** Volume de cada som. O do botão é o mais baixo: toca o tempo todo. */
const LEVEL: Record<ArcadeSound, number> = { happy: 0.7, sad: 0.75, strong: 0.45, phrase: 0.65, button: 0.6, album: 0.6 };

export function renderArcadeSound(ctx: Ctx, kind: ArcadeSound, volume: number, delay = 0): void {
  const master = ctx.createGain();
  // 0,85 é a folga do que foi aprovado nas amostras
  master.gain.value = volume * LEVEL[kind] * 0.85;
  master.connect(ctx.destination);
  PLAYERS[kind](ctx, master, ctx.currentTime + delay);
}
