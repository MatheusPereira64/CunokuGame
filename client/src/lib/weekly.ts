import { useSyncExternalStore } from "react";
import { weekKey } from "@shared/competition";
import { applyMatchToWeekly, emptyProgress, matchContribution, type ChallengeId, type MatchContext, type WeeklyProgress } from "@shared/weeklyChallenges";
import type { FeatId } from "@shared/matchFeats";
import { addFeats } from "./feats";

const STORAGE_KEY = "cunoku_weekly";
const EVENT = "cunoku-weekly";

let cachedRaw: string | null | undefined;
let cached: WeeklyProgress | null = null;

function read(): WeeklyProgress | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return cached;
  }
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  try {
    cached = raw ? (JSON.parse(raw) as WeeklyProgress) : null;
  } catch {
    cached = null;
  }
  return cached;
}

/** Progresso desta semana (semana nova começa zerada; o total de desafios completos continua). */
export function loadWeekly(now = new Date()): WeeklyProgress {
  const week = weekKey(now);
  const stored = read();
  return stored && stored.week === week ? stored : emptyProgress(week, stored?.totalDone ?? 0);
}

/**
 * Partida terminou: soma no progresso da semana. Devolve os desafios completados agora;
 * as conquistas de desafios (cosméticos) entram junto com as outras.
 */
export function recordWeeklyMatch(ctx: MatchContext, now = new Date()): { completed: ChallengeId[]; feats: FeatId[] } {
  const week = weekKey(now);
  const { next, completed, feats } = applyMatchToWeekly(read(), week, matchContribution(ctx));
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    cached = next;
  }
  addFeats(feats);
  window.dispatchEvent(new Event(EVENT));
  return { completed, feats };
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useWeekly(): WeeklyProgress {
  // read() devolve a mesma referência enquanto nada muda; a semana é recalculada na tela
  const stored = useSyncExternalStore(subscribe, read, () => null);
  const week = weekKey(new Date());
  return stored && stored.week === week ? stored : emptyProgress(week, stored?.totalDone ?? 0);
}

/** Primeira vez que esta partida é contada? (marca na sessão para não contar de novo ao recarregar) */
export function markWeeklyRecorded(matchKey: string): boolean {
  const key = `cunoku_weekly_done_${matchKey}`;
  try {
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, "1");
  } catch {
    /* sem armazenamento: conta normalmente */
  }
  return true;
}
