import type { GameState } from "@shared/schema";
import { DEFAULT_RULES } from "@shared/roomRules";
import { createOfflineGame } from "@/utils/localGame";
import type { ChallengeLink } from "@/lib/challengeLink";

export type OfflineLevel = "easy" | "medium" | "hard";
/** Partidas offline especiais, marcadas à parte do estado */
export type OfflineFlag = "professor" | "mirror" | "tutorial";

/** Deixa a partida pronta para a mesa (que lê do sessionStorage) e diz para onde ir. */
export function prepareOfflineMatch(match: { gameState: GameState; playerId: string }, level: OfflineLevel, flags: readonly OfflineFlag[] = []): string {
  const id = match.playerId;
  sessionStorage.setItem(`offline_game_${id}`, JSON.stringify(match.gameState));
  sessionStorage.setItem(`offline_player_${id}`, id);
  sessionStorage.setItem(`offline_difficulty_${id}`, level);
  for (const flag of flags) sessionStorage.setItem(`offline_${flag}_${id}`, "1");
  return `/game/offline?player=${id}&mode=offline`;
}

/** Fila rápida vazia: mesa padrão contra dois bots, sem perguntar nada. */
export function prepareQueueBotsMatch(playerName: string): string {
  return prepareOfflineMatch(createOfflineGame(playerName, 2, "medium", { rules: DEFAULT_RULES }), "medium");
}

/** Desafio de um amigo: mesmo baralho, mesmos bots, mesma dificuldade e mesmas regras. */
export function prepareChallengeMatch(playerName: string, link: ChallengeLink): string {
  const match = createOfflineGame(playerName, link.botIds.length, link.level, {
    rules: { ...DEFAULT_RULES, finalRounds: link.finalRounds, powersOff: link.powersOff, teams: link.teams },
    seed: link.seed,
    botIds: link.botIds,
    challenge: { points: link.points },
  });
  return prepareOfflineMatch(match, link.level);
}
