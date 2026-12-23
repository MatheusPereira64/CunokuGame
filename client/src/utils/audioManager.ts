/**
 * Gerenciador de áudio para o jogo Cunoku
 * Controla músicas de fundo e efeitos sonoros
 */

import { randomFloat } from "@shared/secureRandom";
import { renderArcadeSound, type ArcadeSound } from "./arcadeSounds";
import { renderPowerSound, type PowerSound } from "./powerSounds";

const MENU_TRACK_FILE = "/audio/soundtrack/menu.mp3";
/** Cada partida sorteia uma destas faixas. As chances somam 1. */
const GAME_TRACKS = [
  { file: "/audio/soundtrack/match-pai-de-familia.mp3", chance: 0.2 },
  { file: "/audio/soundtrack/match-frenzy.mp3", chance: 0.2 },
  { file: "/audio/soundtrack/match-brisa-de-bambu.mp3", chance: 0.3 },
  { file: "/audio/soundtrack/match-festival-das-lanternas.mp3", chance: 0.3 },
] as const;

function drawGameTrack(): string {
  let left = randomFloat();
  for (const { file, chance } of GAME_TRACKS) {
    if (left < chance) return file;
    left -= chance;
  }
  return GAME_TRACKS[GAME_TRACKS.length - 1]!.file;
}

function isAbortError(err: unknown): boolean {
  return (err as { name?: string } | null)?.name === "AbortError";
}

class AudioManager {
  /**
   * Um único elemento para todas as faixas: só a que vai tocar é baixada, e o iOS,
   * que libera o som por elemento, aceita a troca de faixa sem um toque novo.
   */
  private readonly music = new Audio();
  /** Faixa que deveria estar tocando (sobrevive a mute/pause). */
  private desiredTrack: string | null = null;
  private loadedTrack: string | null = null;
  private musicVolume: number = 0.5;
  private sfxVolume: number = 0.7;
  private isMuted: boolean = false;
  private userInteracted: boolean = false;
  private audioCtx: AudioContext | null = null;
  private readonly unlockEvents = ["pointerdown", "pointerup", "touchstart", "touchend", "keydown", "click"] as const;
  private unlockHandler: (() => void) | null = null;
  /** Identifica a tentativa de play atual: respostas de tentativas antigas são ignoradas. */
  private playAttempt = 0;

  constructor() {
    const savedMusicVolume = localStorage.getItem("cunoku_music_volume");
    const savedSfxVolume = localStorage.getItem("cunoku_sfx_volume");
    const savedMuted = localStorage.getItem("cunoku_muted");

    if (savedMusicVolume !== null) {
      this.musicVolume = Number.parseFloat(savedMusicVolume);
    }
    if (savedSfxVolume !== null) {
      this.sfxVolume = Number.parseFloat(savedSfxVolume);
    }
    if (savedMuted !== null) {
      this.isMuted = savedMuted === "true";
    }

    this.music.loop = true;
    this.music.preload = "none";
    this.music.volume = this.musicVolume;
    // Ajuda em iOS / WebViews embutidos
    this.music.setAttribute("playsinline", "true");

    this.setupUserInteraction();
    this.setupAutoplayRetries();
  }

  /** Espera o próximo gesto; volta a ser chamado sempre que o navegador bloquear o som. */
  private setupUserInteraction(): void {
    if (this.unlockHandler) return;
    this.unlockHandler = () => {
      this.teardownUnlockListeners();
      this.userInteracted = true;
      this.getAudioContext();
      void this.tryPlay();
    };

    // Vários eventos: em mobile o primeiro gesto pode ser pointer/touch, não click
    const opts: AddEventListenerOptions = { capture: true, passive: true };
    for (const event of this.unlockEvents) {
      document.addEventListener(event, this.unlockHandler, opts);
    }
  }

  private teardownUnlockListeners(): void {
    if (!this.unlockHandler) return;
    for (const event of this.unlockEvents) {
      document.removeEventListener(event, this.unlockHandler, true);
    }
    this.unlockHandler = null;
  }

  /** Tenta de novo quando a página volta a ficar visível: o WebView pausa a música em segundo plano. */
  private setupAutoplayRetries(): void {
    const retry = () => {
      if (this.music.paused) void this.tryPlay();
    };
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") retry();
    });
    window.addEventListener("pageshow", retry);
    window.addEventListener("focus", retry);
  }

  /**
   * Toca a faixa desejada. Se o navegador exigir um gesto, espera por ele: tocar muda
   * enquanto isso baixaria a música de quem talvez nem vá ouvi-la.
   */
  private async tryPlay(): Promise<void> {
    if (!this.desiredTrack || this.isMuted) return;

    const attempt = ++this.playAttempt;
    if (this.loadedTrack !== this.desiredTrack) {
      this.loadedTrack = this.desiredTrack;
      this.music.src = this.desiredTrack;
    }
    this.music.volume = this.musicVolume;

    try {
      await this.music.play();
      if (attempt === this.playAttempt) this.userInteracted = true;
    } catch (err) {
      // Interrompida por pause(): não é bloqueio do navegador, e a faixa não deve voltar a tocar
      if (attempt !== this.playAttempt || isAbortError(err)) return;
      this.setupUserInteraction();
    }
  }

  private pauseMusic(resetTime: boolean): void {
    this.playAttempt += 1;
    this.music.pause();
    if (resetTime) this.music.currentTime = 0;
  }

  private startTrack(track: string): void {
    // Já tocando: chamadas repetidas não recomeçam a faixa
    if (this.desiredTrack === track && !this.music.paused) return;
    this.pauseMusic(true);
    this.desiredTrack = track;
    void this.tryPlay();
  }

  /**
   * Toca a música do menu
   */
  playMenuMusic(): void {
    this.startTrack(MENU_TRACK_FILE);
  }

  /**
   * Toca a música da partida
   */
  playGameMusic(): void {
    // Sorteia só ao começar: chamadas repetidas na mesma partida mantêm a faixa
    const current = GAME_TRACKS.find((track) => track.file === this.desiredTrack)?.file;
    this.startTrack(current ?? drawGameTrack());
  }

  /**
   * Para todas as músicas
   */
  stopAllMusic(): void {
    this.desiredTrack = null;
    this.pauseMusic(true);
  }

  playGameWon(): void {
    if (this.isMuted || !this.userInteracted) return;

    const sound = new Audio("/audio/sfx/game-won.mp3");
    sound.volume = this.sfxVolume;
    sound.play().catch((err) => {
      console.warn("Failed to play game won sound:", err);
    });
  }

  playGameLost(): void {
    if (this.isMuted || !this.userInteracted) return;

    const sound = new Audio("/audio/sfx/game-lost.mp3");
    sound.volume = this.sfxVolume;
    sound.play().catch((err) => {
      console.warn("Failed to play game lost sound:", err);
    });
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    this.audioCtx ??= new Ctor();
    if (this.audioCtx.state === "suspended") {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private canPlaySfx(): boolean {
    return !this.isMuted && this.userInteracted && this.sfxVolume > 0;
  }

  playCardSlide(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const duration = 0.18;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (randomFloat() * 2 - 1) * (1 - i / bufferSize);
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(2600, ctx.currentTime);
    filter.Q.value = 0.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(this.sfxVolume * 0.35, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  }

  playCardFlip(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(680, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1150, ctx.currentTime + 0.06);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(this.sfxVolume * 0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);

    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
  }

  playSwap(): void {
    if (!this.canPlaySfx()) return;
    this.playCardSlide();
    setTimeout(() => this.playCardSlide(), 160);
  }

  playPenalty(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(180, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(90, ctx.currentTime + 0.3);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(this.sfxVolume * 0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);

    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  }

  /** Som próprio de um poder, ou o alerta de que mexeram nas suas cartas. */
  playPower(kind: PowerSound, delay = 0): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.getAudioContext();
    if (ctx) renderPowerSound(ctx, kind, this.sfxVolume, delay);
  }

  /** Sons de fliperama: reações, botões e bot novo no álbum. */
  playArcade(kind: ArcadeSound, delay = 0): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.getAudioContext();
    if (ctx) renderArcadeSound(ctx, kind, this.sfxVolume, delay);
  }

  /** Dois golpes de taiko; o segundo cai no impacto do anúncio de Cunoku. */
  playCunokuCall(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const hit = (startOffset: number, volume: number) => {
      const start = ctx.currentTime + startOffset;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(150, start);
      osc.frequency.exponentialRampToValueAtTime(45, start + 0.5);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(this.sfxVolume * volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.8);

      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.85);
    };

    hit(0.12, 0.35);
    hit(0.35, 0.8);
  }

  playYourTurn(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const playNote = (freq: number, startOffset: number) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, ctx.currentTime + startOffset);
      gain.gain.linearRampToValueAtTime(this.sfxVolume * 0.22, ctx.currentTime + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + 0.28);

      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + startOffset);
      osc.stop(ctx.currentTime + startOffset + 0.3);
    };

    playNote(659.25, 0);
    playNote(880, 0.14);
  }

  /** Três bipes curtos e agudos: faltam 10 segundos da vez. */
  playTimeWarning(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;
    for (const offset of [0, 0.18, 0.36]) {
      const start = ctx.currentTime + offset;
      const osc = ctx.createOscillator();
      osc.type = "square";
      osc.frequency.setValueAtTime(1046.5, start);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(this.sfxVolume * 0.12, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.13);
    }
  }

  /** Nota curta que sobe com o valor somado no resumo da partida. */
  playScoreTick(step: number): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(440 * Math.pow(2, Math.min(step, 12) / 12), ctx.currentTime);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(this.sfxVolume * 0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.16);
  }

  /** Arpejo de conquista desbloqueada. */
  playAchievement(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const start = ctx.currentTime + i * 0.09;
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(this.sfxVolume * 0.2, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  setMusicVolume(volume: number): void {
    this.musicVolume = Math.max(0, Math.min(1, volume));
    this.music.volume = this.musicVolume;
    localStorage.setItem("cunoku_music_volume", this.musicVolume.toString());
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  setSfxVolume(volume: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, volume));
    localStorage.setItem("cunoku_sfx_volume", this.sfxVolume.toString());
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  /**
   * Muta/desmuta o áudio.
   * Mute apenas pausa (mantém a faixa desejada); desmute retoma essa faixa.
   */
  setMuted(muted: boolean): void {
    this.isMuted = muted;
    localStorage.setItem("cunoku_muted", muted.toString());

    if (muted) {
      // Não zera desiredTrack — senão o desmute não sabe o que retomar
      this.pauseMusic(false);
    } else {
      void this.tryPlay();
    }
  }

  getMuted(): boolean {
    return this.isMuted;
  }
}

export const audioManager = new AudioManager();
