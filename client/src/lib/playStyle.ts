import type { GameAction, GameState } from "@shared/schema";
import {
  EMPTY_STYLE_STATS,
  recordStyleAction,
  recordStyleGame,
  styleFromStats,
  type PlayStyle,
  type StyleStats,
} from "@shared/botStyle";

/**
 * Seu estilo de jogo, contado no aparelho (nada sai dele). O bot Reflexo usa isto para jogar como você.
 */
const STORAGE_KEY = "cunoku_play_style";
/** Última partida contada: recarregar a página no fim não conta a mesma partida de novo */
const LAST_GAME_KEY = "cunoku_play_style_last";

export function loadStyleStats(): StyleStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STYLE_STATS;
    const parsed = JSON.parse(raw) as Partial<StyleStats>;
    const stats = { ...EMPTY_STYLE_STATS };
    for (const key of Object.keys(stats) as (keyof StyleStats)[]) {
      const value = parsed[key];
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) stats[key] = value;
    }
    return stats;
  } catch {
    return EMPTY_STYLE_STATS;
  }
}

function saveStyleStats(stats: StyleStats): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    /* sem armazenamento: o Reflexo joga no padrão */
  }
}

export function loadPlayStyle(): PlayStyle {
  return styleFromStats(loadStyleStats());
}

/** Conta uma jogada sua (estado de antes da jogada). */
export function recordPlayStyle(state: GameState, playerId: string, action: GameAction): void {
  const before = loadStyleStats();
  const after = recordStyleAction(before, state, playerId, action);
  if (after !== before) saveStyleStats(after);
}

/** Conta uma partida terminada, uma vez por partida. */
export function recordPlayStyleGame(matchKey: string): void {
  try {
    if (localStorage.getItem(LAST_GAME_KEY) === matchKey) return;
    localStorage.setItem(LAST_GAME_KEY, matchKey);
  } catch {
    return;
  }
  saveStyleStats(recordStyleGame(loadStyleStats()));
}

/** Bots do Reflexo ganham o nome da opção: "Reflexo", "Reflexo 2"... */
export function nameMirrorBots(state: GameState, baseName: string): void {
  // O Reflexo joga como você: no aparelho de um amigo seria outro bot, então não vira desafio
  delete state.seed;
  state.players
    .filter((p) => p.isBot)
    .forEach((p, i) => {
      p.name = i === 0 ? baseName : `${baseName} ${i + 1}`;
      // O Reflexo é você: sai o rosto do elenco e entra o robô
      p.iconId = "robot";
      p.accent = "slate";
      delete p.botId;
    });
}
