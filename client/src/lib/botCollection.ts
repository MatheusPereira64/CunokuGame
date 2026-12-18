import { useSyncExternalStore } from "react";
import type { GameState } from "@shared/schema";
import { applyMatchToCollection, collectionFeats, type BotCollection } from "@shared/botCollection";
import type { FeatId } from "@shared/matchFeats";

const STORAGE_KEY = "cunoku_bot_collection";
const EVENT = "cunoku-bot-collection";
const EMPTY: BotCollection = {};

let cachedRaw: string | null | undefined;
let cached: BotCollection = EMPTY;

function parse(raw: string | null): BotCollection {
  if (!raw) return EMPTY;
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return EMPTY;
  const clean: BotCollection = {};
  for (const [id, record] of Object.entries(parsed as Record<string, { met?: unknown; beaten?: unknown } | null>)) {
    const met = Number(record?.met);
    const beaten = Number(record?.beaten);
    if (met > 0) clean[id] = { met, beaten: beaten > 0 ? beaten : 0 };
  }
  return clean;
}

/** Álbum de bots deste aparelho (a mesma referência enquanto nada muda). */
export function loadBotCollection(): BotCollection {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return cached;
  }
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  try {
    cached = parse(raw);
  } catch {
    cached = EMPTY;
  }
  return cached;
}

/** Anota os bots da partida que terminou; devolve os vencidos pela primeira vez e as conquistas do álbum. */
export function recordBotCollection(state: GameState, playerId: string): { firstWins: string[]; feats: FeatId[] } {
  const before = loadBotCollection();
  const { next, firstWins } = applyMatchToCollection(before, state, playerId);
  if (next === before) return { firstWins, feats: [] };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* sem armazenamento: o álbum vale só nesta sessão */
    cached = next;
  }
  window.dispatchEvent(new Event(EVENT));
  return { firstWins, feats: collectionFeats(next) };
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useBotCollection(): BotCollection {
  return useSyncExternalStore(subscribe, loadBotCollection, () => EMPTY);
}
