import type { GameState } from "@shared/schema";

/**
 * Partida contra bots em andamento, guardada no aparelho: fechar o app ou a aba no meio
 * não perde o jogo. O sessionStorage (que a mesa usa) some quando a aba fecha; isto não.
 */
const STORAGE_KEY = "cunoku_offline_resume";
/** Depois de uma semana parada, a partida não é mais oferecida. */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type OfflineResume = {
  playerId: string;
  state: GameState;
  difficulty: "easy" | "medium" | "hard";
  professor: boolean;
  /** Contra o Reflexo (bots com o seu estilo) */
  mirror?: boolean;
  savedAt: number;
};

function session(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Guarda a jogada mais recente; partida terminada (ou tutorial) não fica para retomar. */
export function saveOfflineResume(playerId: string, state: GameState, now = Date.now()): void {
  try {
    if (session(`offline_tutorial_${playerId}`) === "1") return;
    if (state.winnerId) {
      clearOfflineResume(playerId);
      return;
    }
    const difficulty = (session(`offline_difficulty_${playerId}`) as OfflineResume["difficulty"] | null) ?? "medium";
    const saved: OfflineResume = { playerId, state, difficulty, professor: session(`offline_professor_${playerId}`) === "1", mirror: session(`offline_mirror_${playerId}`) === "1", savedAt: now };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    /* sem espaço ou sem armazenamento: a partida segue, só não dá para retomar */
  }
}

export function loadOfflineResume(now = Date.now()): OfflineResume | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as OfflineResume;
    const valid =
      typeof saved?.playerId === "string" &&
      Array.isArray(saved.state?.players) &&
      saved.state.players.some((p) => p.id === saved.playerId) &&
      !saved.state.winnerId &&
      now - saved.savedAt <= MAX_AGE_MS;
    if (!valid) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return saved;
  } catch {
    return null;
  }
}

/** Some com a partida guardada; com `playerId`, só se for a mesma partida. */
export function clearOfflineResume(playerId?: string): void {
  try {
    if (playerId) {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw && (JSON.parse(raw) as OfflineResume).playerId !== playerId) return;
    }
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* nada a limpar */
  }
}

/** Devolve a partida para a mesa (que lê do sessionStorage) e diz para onde ir. */
export function restoreOfflineResume(saved: OfflineResume): string {
  const id = saved.playerId;
  sessionStorage.setItem(`offline_game_${id}`, JSON.stringify(saved.state));
  sessionStorage.setItem(`offline_player_${id}`, id);
  sessionStorage.setItem(`offline_difficulty_${id}`, saved.difficulty);
  if (saved.professor) sessionStorage.setItem(`offline_professor_${id}`, "1");
  if (saved.mirror) sessionStorage.setItem(`offline_mirror_${id}`, "1");
  return `/game/offline?player=${id}&mode=offline`;
}
