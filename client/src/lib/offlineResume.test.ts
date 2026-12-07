import { beforeEach, describe, expect, it } from "vitest";
import type { GameState, Player } from "@shared/schema";
import { clearOfflineResume, loadOfflineResume, restoreOfflineResume, saveOfflineResume } from "./offlineResume";

// Ambiente de teste sem navegador: os dois armazenamentos mínimos
function memoryStorage() {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
}
const local = memoryStorage();
const session = memoryStorage();
Object.assign(globalThis, { localStorage: local, sessionStorage: session });

const player = (id: string, isBot: boolean): Player => ({ id, name: id, isBot, isConnected: true, hand: [], score: 0, knownCards: {} });
const state = (patch: Partial<GameState> = {}): GameState => ({
  deck: [],
  discardPile: [],
  players: [player("me", false), player("bot1", true), player("bot2", true)],
  currentPlayerIndex: 0,
  turnPhase: "draw",
  drawnCard: null,
  drawnFromDiscard: false,
  round: 4,
  winnerId: null,
  logs: [],
  ...patch,
});

describe("retomar partida contra bots", () => {
  beforeEach(() => {
    local.store.clear();
    session.store.clear();
  });

  it("guarda a jogada com a dificuldade e devolve a partida para a mesa", () => {
    session.setItem("offline_difficulty_me", "hard");
    saveOfflineResume("me", state(), 1000);
    const saved = loadOfflineResume(2000);
    expect(saved).toMatchObject({ playerId: "me", difficulty: "hard", professor: false });
    expect(saved?.state.round).toBe(4);

    session.store.clear();
    expect(restoreOfflineResume(saved!)).toBe("/game/offline?player=me&mode=offline");
    expect(JSON.parse(session.getItem("offline_game_me")!).round).toBe(4);
    expect(session.getItem("offline_difficulty_me")).toBe("hard");
  });

  it("partida terminada, tutorial e partida velha não ficam para retomar", () => {
    saveOfflineResume("me", state(), 1000);
    saveOfflineResume("me", state({ winnerId: "bot1" }), 2000);
    expect(loadOfflineResume(3000)).toBeNull();

    session.setItem("offline_tutorial_me", "1");
    saveOfflineResume("me", state(), 1000);
    expect(loadOfflineResume(2000)).toBeNull();

    session.store.clear();
    saveOfflineResume("me", state(), 0);
    expect(loadOfflineResume(8 * 24 * 60 * 60 * 1000)).toBeNull();
  });

  it("limpar a partida de outro jogador não apaga a guardada", () => {
    saveOfflineResume("me", state(), 1000);
    clearOfflineResume("outro");
    expect(loadOfflineResume(2000)).not.toBeNull();
    clearOfflineResume("me");
    expect(loadOfflineResume(2000)).toBeNull();
  });
});
