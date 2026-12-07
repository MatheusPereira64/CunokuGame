import { useSyncExternalStore } from "react";

/** Preferências de acessibilidade, guardadas no aparelho. */
export type A11ySettings = {
  /** Baralho de 4 cores: cada naipe com cor própria, não só vermelho e preto */
  colorblind: boolean;
  /** Corta animações e giros, mesmo com o sistema permitindo movimento */
  reduceMotion: boolean;
};

const STORAGE_KEY = "cunoku_a11y";
const EVENT = "cunoku-a11y";
const DEFAULTS: A11ySettings = { colorblind: false, reduceMotion: false };

let cachedRaw: string | null | undefined;
let cached: A11ySettings = DEFAULTS;

export function loadA11y(): A11ySettings {
  if (typeof window === "undefined") return DEFAULTS;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return cached;
  }
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  try {
    const parsed = raw ? (JSON.parse(raw) as Partial<A11ySettings>) : {};
    cached = { colorblind: parsed.colorblind === true, reduceMotion: parsed.reduceMotion === true };
  } catch {
    cached = DEFAULTS;
  }
  return cached;
}

/** Aplica no <html> as classes que o CSS usa (menos movimento, baralho de 4 cores). */
export function applyA11yClasses(settings: A11ySettings = loadA11y()): void {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("reduce-motion", settings.reduceMotion);
  document.documentElement.classList.toggle("four-color", settings.colorblind);
}

export function saveA11y(patch: Partial<A11ySettings>): void {
  const next = { ...loadA11y(), ...patch };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* sem armazenamento: vale só até fechar */
  }
  applyA11yClasses(next);
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useA11y(): A11ySettings {
  return useSyncExternalStore(subscribe, loadA11y, () => DEFAULTS);
}

export type Suit = "hearts" | "diamonds" | "clubs" | "spades";

/**
 * Cor do naipe. No baralho de 4 cores (modo daltônico) ouros fica azul e paus verde-escuro,
 * e copas e espadas ganham tons que se distinguem também pelo brilho.
 */
export function suitColorClass(suit: string | undefined, fourColor: boolean): string {
  if (!fourColor) return suit === "hearts" || suit === "diamonds" ? "text-red-600" : "text-gray-900";
  switch (suit) {
    case "hearts":
      return "text-red-700";
    case "diamonds":
      return "text-blue-700";
    case "clubs":
      return "text-emerald-800";
    default:
      return "text-gray-950";
  }
}
