import { describe, expect, it } from "vitest";
import type { GameState } from "@shared/schema";
import { DEFAULT_RULES } from "@shared/roomRules";
import { applyBotReactions } from "@shared/cardPowers";
import { BotPlayer } from "@/utils/botPlayer";
import { createOfflineGame } from "@/utils/localGame";
import { processOfflineAction } from "@/utils/offlineGameLogic";
import { challengeFromMatch, challengePathFromUrl, decodeChallenge, encodeChallenge, type ChallengeLink } from "./challengeLink";

const LINK: ChallengeLink = { seed: "abc123def456", points: 4, level: "hard", botIds: ["mimi", "rei-dragao"], finalRounds: 3, powersOff: ["queen"], teams: false };
const pack = (data: unknown) => btoa(JSON.stringify(data)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

const faces = (cards: { rank: string; suit: string }[]) => cards.map((c) => `${c.rank}${c.suit[0]}`).join(" ");
const table = (s: GameState) => ({ deck: faces(s.deck), discard: faces(s.discardPile), hands: s.players.map((p) => faces(p.hand)), bots: s.players.filter((p) => p.isBot).map((p) => p.botId) });

/** Joga a partida até o fim; a primeira pessoa segue as mesmas decisões do bot médio. */
function playOut(start: GameState, level: ChallengeLink["level"]): GameState {
  const bot = new BotPlayer("b", level);
  let state = structuredClone(start);
  for (let i = 0; i < 1500 && !state.winnerId; i++) {
    const index = state.currentPlayerIndex;
    const action = bot.decideFinish(state, index) ? ({ type: "declare_finish" } as const) : bot.decideTurn(state, index);
    state = processOfflineAction(structuredClone(state), action, state.players[index]!.id);
    state = applyBotReactions(state, (s, id, cardIndex) => processOfflineAction(structuredClone(s), { type: "matched_discard", cardIndex }, id), () => true);
  }
  return state;
}

describe("link de desafio", () => {
  it("vai e volta pelo link, sem levar nome nenhum", () => {
    const code = encodeChallenge(LINK);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeChallenge(code)).toEqual(LINK);
  });

  it("recusa link cortado, inventado ou com bots que não existem", () => {
    const code = encodeChallenge(LINK);
    for (const bad of ["", "abc", code.slice(0, -6), "%%%", "A".repeat(700)]) expect(decodeChallenge(bad)).toBeNull();
    expect(decodeChallenge(pack([1, "abc123", 4, "hard", ["ninguem"], 3, [], 0]))).toBeNull();
    expect(decodeChallenge(pack([1, "abc123", 4, "hard", ["mimi", "mimi"], 3, [], 0]))).toBeNull();
    expect(decodeChallenge(pack([1, "abc123", 99999, "hard", ["mimi"], 3, [], 0]))).toBeNull();
    expect(decodeChallenge(pack([1, "<script>", 4, "hard", ["mimi"], 3, [], 0]))).toBeNull();
    // Duplas só com quatro na mesa
    expect(decodeChallenge(pack([1, "abc123", 4, "hard", ["mimi"], 3, [], 1]))).toBeNull();
  });

  it("lê o caminho de links https e cunoku://", () => {
    expect(challengePathFromUrl("https://cunoku.cunokugame.workers.dev/desafio/WzEs-_a?x=1")).toBe("/desafio/WzEs-_a");
    expect(challengePathFromUrl("cunoku://desafio/WzEs")).toBe("/desafio/WzEs");
    expect(challengePathFromUrl("https://cunoku.cunokugame.workers.dev/join/ABCD")).toBeNull();
  });

  it("a mesma semente dá as mesmas cartas e os mesmos bots; sementes diferentes, não", () => {
    const first = createOfflineGame("Ana", 3, "hard", { rules: DEFAULT_RULES }).gameState;
    const botIds = first.players.filter((p) => p.isBot).map((p) => p.botId!);
    const again = createOfflineGame("Bia", 3, "hard", { rules: DEFAULT_RULES, seed: first.seed, botIds }).gameState;
    expect(table(again)).toEqual(table(first));
    expect(table(createOfflineGame("Bia", 3, "hard", { botIds }).gameState).deck).not.toBe(table(first).deck);
  });

  it("jogando igual, a partida inteira se repete e gera o mesmo desafio", () => {
    for (const seed of ["semente1", "semente2", "semente3"]) {
      const botIds = ["mimi", "kage"];
      const a = createOfflineGame("Ana", 2, "medium", { seed, botIds });
      const b = createOfflineGame("Bia", 2, "medium", { seed, botIds });
      const endA = playOut(a.gameState, "medium");
      const endB = playOut(b.gameState, "medium");
      expect(endA.winnerId).toBeTruthy();
      expect(table(endB)).toEqual(table(endA));
      const link = challengeFromMatch(endA, a.playerId, "medium");
      expect(link).toEqual({ seed, points: endA.players[0]!.score, level: "medium", botIds, finalRounds: 3, powersOff: [], teams: false });
      expect(challengeFromMatch(endB, b.playerId, "medium")).toEqual(link);
      expect(decodeChallenge(encodeChallenge(link!))).toEqual(link);
    }
  });

  it("com semente, nenhuma partida trava: todas chegam ao fim", () => {
    for (const level of ["easy", "medium", "hard"] as const) {
      for (let i = 0; i < 40; i++) {
        const { gameState } = createOfflineGame("Ana", 1 + (i % 5), level, { seed: `trava${level}${i}` });
        expect(playOut(gameState, level).winnerId, `${level} ${i}`).toBeTruthy();
      }
    }
  });

  it("não oferece desafio sem semente, no meio da partida ou contra o Reflexo", () => {
    const { gameState, playerId } = createOfflineGame("Ana", 1, "easy", { seed: "abcdef" });
    expect(challengeFromMatch(gameState, playerId, "easy")).toBeNull();
    const over = { ...gameState, winnerId: playerId };
    expect(challengeFromMatch(over, playerId, "easy")).not.toBeNull();
    expect(challengeFromMatch({ ...over, seed: undefined }, playerId, "easy")).toBeNull();
    expect(challengeFromMatch({ ...over, players: over.players.map((p) => ({ ...p, botId: undefined })) }, playerId, "easy")).toBeNull();
  });
});
