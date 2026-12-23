import { isRewardUnlocked } from "@shared/matchFeats";
import { loadFeats } from "./feats";

export type CardBackId = "seigaiha" | "asanoha" | "shippo" | "sakura" | "kin" | "murasaki" | "kumo" | "ryu" | "natal";
export type TableMatId = "tatami" | "urushi" | "night" | "washi" | "kin" | "kumo" | "ryu" | "natal";

export const CARD_BACKS: CardBackId[] = ["seigaiha", "asanoha", "shippo", "sakura", "kin", "murasaki", "kumo", "ryu", "natal"];
export const TABLE_MATS: TableMatId[] = ["tatami", "urushi", "night", "washi", "kin", "kumo", "ryu", "natal"];

/** Temas claros: tapete de papel washi e verso de sakura. */
export const LIGHT_THEME = new Set<string>(["washi", "sakura"]);

/**
 * Itens de evento: voltam sozinhos todo ano entre as duas datas (mês 0 = janeiro, dias inclusivos)
 * e somem depois, sem precisar mexer no código.
 */
const SEASONAL: Record<string, { month: number; from: number; to: number }> = {
  natal: { month: 11, from: 22, to: 31 },
};

export function isSeasonal(id: string): boolean {
  return id in SEASONAL;
}

export function isInSeason(id: string, now = new Date()): boolean {
  const season = SEASONAL[id];
  if (!season) return true;
  return now.getMonth() === season.month && now.getDate() >= season.from && now.getDate() <= season.to;
}

/** Liberado pela conquista (se precisar de uma) e dentro da estação. */
export function isThemeItemAvailable(kind: "back" | "mat", id: string, feats: readonly string[], now = new Date()): boolean {
  return isInSeason(id, now) && isRewardUnlocked(kind, id, feats);
}

const STORAGE_KEY = "cunoku_table_theme";
const EVENT = "cunoku-theme";

export type TableTheme = {
  back: CardBackId;
  mat: TableMatId;
  /** Neve caindo sobre a mesa de Natal */
  snow: boolean;
};

/** O que vai para o aparelho: `base*` é a escolha de antes do evento, que volta quando ele acaba. */
type StoredTheme = Partial<TableTheme> & { baseBack?: CardBackId; baseMat?: TableMatId };

const DEFAULT_THEME: TableTheme = { back: "seigaiha", mat: "tatami", snow: true };

/** useSyncExternalStore exige a mesma referência enquanto o valor não muda. */
let cachedTheme: TableTheme = DEFAULT_THEME;
let cachedRaw: string | null | undefined;
/** Dia da última leitura: com o app aberto na virada, o evento começa e acaba na hora certa. */
let cachedDay = "";

function isBack(value: unknown): value is CardBackId {
  return CARD_BACKS.includes(value as CardBackId);
}

function isMat(value: unknown): value is TableMatId {
  return TABLE_MATS.includes(value as TableMatId);
}

function firstAvailable<T extends string>(kind: "back" | "mat", ids: unknown[], valid: (v: unknown) => v is T, fallback: T): T {
  const feats = loadFeats();
  return ids.filter(valid).find((id) => isThemeItemAvailable(kind, id, feats)) ?? fallback;
}

export function loadTableTheme(): TableTheme {
  if (typeof window === "undefined") return DEFAULT_THEME;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return cachedTheme;
  }
  const day = new Date().toDateString();
  if (raw === cachedRaw && day === cachedDay) return cachedTheme;
  cachedRaw = raw;
  cachedDay = day;
  if (!raw) {
    cachedTheme = DEFAULT_THEME;
    return cachedTheme;
  }
  try {
    const parsed = JSON.parse(raw) as StoredTheme;
    // Item fora da época (ou de conquista que este aparelho não tem) dá lugar ao de antes, ou ao padrão
    const next: TableTheme = {
      back: firstAvailable("back", [parsed.back, parsed.baseBack], isBack, DEFAULT_THEME.back),
      mat: firstAvailable("mat", [parsed.mat, parsed.baseMat], isMat, DEFAULT_THEME.mat),
      snow: parsed.snow !== false,
    };
    if (cachedTheme.back === next.back && cachedTheme.mat === next.mat && cachedTheme.snow === next.snow) return cachedTheme;
    cachedTheme = next;
    return cachedTheme;
  } catch {
    cachedTheme = DEFAULT_THEME;
    return cachedTheme;
  }
}

function storedTheme(): StoredTheme {
  try {
    return (JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as StoredTheme | null) ?? {};
  } catch {
    return {};
  }
}

export function saveTableTheme(patch: Partial<TableTheme>): void {
  const stored = storedTheme();
  const next = { ...loadTableTheme(), ...patch };
  const before = { back: stored.back, mat: stored.mat };
  const toStore: StoredTheme = {
    ...next,
    baseBack: isSeasonal(next.back) ? (isBack(before.back) && !isSeasonal(before.back) ? before.back : stored.baseBack) : next.back,
    baseMat: isSeasonal(next.mat) ? (isMat(before.mat) && !isSeasonal(before.mat) ? before.mat : stored.baseMat) : next.mat,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
  window.dispatchEvent(new Event(EVENT));
}

/** Um toque: tapete e verso de Natal, com neve. */
export function applyChristmasTable(): void {
  saveTableTheme({ back: "natal", mat: "natal", snow: true });
}

const CHRISTMAS_OFFER_KEY = "cunoku_christmas_offer";

/** O convite da mesa de Natal aparece uma vez por ano, para quem ainda não a colocou. */
export function shouldOfferChristmas(now = new Date()): boolean {
  if (!isInSeason("natal", now) || loadTableTheme().mat === "natal") return false;
  try {
    return localStorage.getItem(CHRISTMAS_OFFER_KEY) !== String(now.getFullYear());
  } catch {
    return false;
  }
}

export function closeChristmasOffer(now = new Date()): void {
  try {
    localStorage.setItem(CHRISTMAS_OFFER_KEY, String(now.getFullYear()));
  } catch {
    /* sem armazenamento: volta a aparecer na próxima vez */
  }
}

export function subscribeTableTheme(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
