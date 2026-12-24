import { existsSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { musicBotOf } from "./gameTracks";

/** Imita a política de iOS/Safari: o elemento só toca depois de tocar dentro de um gesto. */
let inGesture = false;

class FakeAudio {
  static instances: FakeAudio[] = [];
  loop = false;
  preload = "";
  volume = 1;
  paused = true;
  currentTime = 0;
  unlocked = false;
  /** Quando true, play() fica pendente como num arquivo ainda carregando. */
  static slow = false;
  private pending: { resolve: () => void; reject: (e: Error) => void }[] = [];

  constructor(public src = "") {
    FakeAudio.instances.push(this);
  }
  setAttribute() {}
  addEventListener() {}

  play(): Promise<void> {
    if (inGesture) this.unlocked = true;
    if (!this.unlocked) {
      return Promise.reject(Object.assign(new Error("blocked"), { name: "NotAllowedError" }));
    }
    this.paused = false;
    if (!FakeAudio.slow) return Promise.resolve();
    return new Promise((resolve, reject) => this.pending.push({ resolve, reject }));
  }

  pause() {
    this.paused = true;
    const aborted = Object.assign(new Error("aborted"), { name: "AbortError" });
    this.pending.splice(0).forEach((p) => p.reject(aborted));
  }

  finishLoading() {
    this.pending.splice(0).forEach((p) => p.resolve());
  }
}

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

/** Valor do sorteio da música da partida; 0,3 cai em match-frenzy. */
let nextRandom = 0.3;

async function setup() {
  vi.resetModules();
  nextRandom = 0.3;
  vi.doMock("@shared/secureRandom", () => ({ randomFloat: () => nextRandom }));
  FakeAudio.instances = [];
  FakeAudio.slow = false;
  inGesture = false;

  const listeners = new Map<string, Set<() => void>>();
  const target = {
    addEventListener: (type: string, fn: () => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: () => void) => {
      listeners.get(type)?.delete(fn);
    },
  };
  const store = new Map<string, string>();
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("document", { ...target, visibilityState: "visible" });
  vi.stubGlobal("window", { ...target });
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
  });

  const { audioManager } = await import("./audioManager");
  const [music] = FakeAudio.instances as [FakeAudio];
  const tap = async () => {
    inGesture = true;
    Array.from(listeners.get("pointerdown") ?? []).forEach((fn) => fn());
    inGesture = false;
    await flush();
  };
  return { audioManager, music, tap };
}

const playing = (music: FakeAudio) => (music.paused ? null : music.src.split("/").pop());

describe("sorteio da música da partida", () => {
  beforeEach(() => vi.unstubAllGlobals());

  const start = async (random: number) => {
    const ctx = await setup();
    ctx.audioManager.playMenuMusic();
    await ctx.tap();
    nextRandom = random;
    ctx.audioManager.playGameMusic();
    await flush();
    return ctx;
  };

  it.each([
    [0, "match-pai-de-familia.mp3"],
    [0.19, "match-pai-de-familia.mp3"],
    [0.21, "match-frenzy.mp3"],
    [0.39, "match-frenzy.mp3"],
    [0.41, "match-brisa-de-bambu.mp3"],
    [0.69, "match-brisa-de-bambu.mp3"],
    [0.71, "match-festival-das-lanternas.mp3"],
    [0.9999999, "match-festival-das-lanternas.mp3"],
  ])("sorteio %f toca %s", async (random, file) => {
    const { music } = await start(random);
    expect(playing(music)).toBe(file);
    expect(existsSync(`client/public/audio/soundtrack/${file}`)).toBe(true);
  });

  it.each([
    [0.49, "bot-imperador-shenyang.mp3"],
    [0.51, "bot-imperador-chinatown.mp3"],
  ])("com o Imperador na mesa, sorteio %f toca %s", async (random, file) => {
    const { audioManager, music } = await start(random);
    audioManager.stopAllMusic();
    audioManager.playGameMusic("imperador");
    await flush();
    expect(playing(music)).toBe(file);
    expect(existsSync(`client/public/audio/soundtrack/${file}`)).toBe(true);
    // Na partida seguinte, sem ele, volta a trilha comum
    audioManager.playGameMusic(undefined);
    await flush();
    expect(playing(music)).toMatch(/^match-/);
  });

  it("só o Imperador traz música própria, e só como bot", () => {
    expect(musicBotOf([{ isBot: false }, { isBot: true, botId: "mimi" }, { isBot: true, botId: "imperador" }])).toBe("imperador");
    expect(musicBotOf([{ isBot: false, botId: "imperador" }, { isBot: true, botId: "rainha" }])).toBeUndefined();
    expect(musicBotOf(undefined)).toBeUndefined();
  });

  it("mantém a faixa na mesma partida e sorteia de novo na seguinte", async () => {
    const { audioManager, music } = await start(0);
    nextRandom = 0.3;
    audioManager.playGameMusic();
    await flush();
    expect(playing(music)).toBe("match-pai-de-familia.mp3");

    audioManager.stopAllMusic();
    audioManager.playGameMusic();
    await flush();
    expect(playing(music)).toBe("match-frenzy.mp3");
  });
});

describe("download sob demanda", () => {
  beforeEach(() => vi.unstubAllGlobals());

  it("abrir o menu não toca nem pré-carrega nada antes do primeiro toque", async () => {
    const { audioManager, music, tap } = await setup();
    expect(FakeAudio.instances).toHaveLength(1);
    expect(music.preload).toBe("none");
    expect(music.src).toBe("");
    audioManager.playMenuMusic();
    await flush();
    expect(music.paused).toBe(true);

    await tap();
    expect(playing(music)).toBe("menu.mp3");
  });

  it("com o som desligado não carrega a música, e ligar o som toca", async () => {
    const { audioManager, music, tap } = await setup();
    audioManager.setMuted(true);
    audioManager.playMenuMusic();
    await tap();
    expect(music.src).toBe("");

    inGesture = true;
    audioManager.setMuted(false);
    inGesture = false;
    await flush();
    expect(playing(music)).toBe("menu.mp3");
  });
});

describe("música da partida", () => {
  beforeEach(() => vi.unstubAllGlobals());

  it("toca depois de um único toque no menu, mesmo iniciada sem gesto", async () => {
    const { audioManager, music, tap } = await setup();
    audioManager.playMenuMusic();
    await flush();
    await tap();
    audioManager.stopAllMusic();
    audioManager.playGameMusic();
    await flush();
    expect(playing(music)).toBe("match-frenzy.mp3");
  });

  it("toca no próximo toque se o navegador bloquear a faixa da partida", async () => {
    const { audioManager, music, tap } = await setup();
    await tap();
    audioManager.playGameMusic();
    await flush();
    expect(playing(music)).toBeNull();

    await tap();
    expect(playing(music)).toBe("match-frenzy.mp3");
  });

  it("uma tentativa abortada não atrapalha a tentativa nova", async () => {
    const { audioManager, music, tap } = await setup();
    audioManager.playMenuMusic();
    await tap();
    FakeAudio.slow = true;

    audioManager.playGameMusic();
    audioManager.stopAllMusic();
    audioManager.playGameMusic();
    await flush();
    music.finishLoading();
    await flush();
    expect(playing(music)).toBe("match-frenzy.mp3");
  });

  it("não toca nada depois de parar a música", async () => {
    const { audioManager, music, tap } = await setup();
    audioManager.playMenuMusic();
    await tap();
    audioManager.stopAllMusic();
    await tap();
    expect(playing(music)).toBeNull();
  });
});
