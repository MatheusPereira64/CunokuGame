import type { Player } from "@shared/schema";
import { Card } from "@shared/schema";

/** Todas as cartas do baralho possuem habilidade especial */
export function hasSpecialAbility(card: Card | null | undefined): boolean {
  if (!card) return false;
  return ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "Joker"].includes(card.rank);
}

export function getAbilityDescription(rank: string, t: (key: string) => string): string {
  switch (rank) {
    case "A":
    case "2":
      return t("game.abilityWind");
    case "3":
    case "4":
      return t("game.abilitySeal");
    case "J":
      return t("game.abilityJack");
    case "Q":
      return t("game.abilityQueen");
    case "K":
      return t("game.abilityKing");
    case "Joker":
      return t("game.abilityJoker");
    case "5":
    case "6":
      return t("game.abilityPeekOpponent");
    case "7":
    case "8":
      return t("game.abilityPeekOwn");
    case "9":
    case "10":
      return t("game.abilitySwap");
    default:
      return "";
  }
}

/** Ação escolhida no modal de habilidade, resolvida pelo Game */
/** Os ids identificam a carta tocada mesmo que a mão mude antes de a jogada chegar. */
export type AbilityAction =
  | { kind: "wind"; targetPlayerId: string }
  | { kind: "seal"; targetPlayerId: string; cardIndex: number; cardId?: string }
  | { kind: "jack" }
  | { kind: "queen"; targetPlayerId: string }
  | { kind: "king"; targetPlayerId: string }
  | { kind: "joker_reveal" }
  | { kind: "joker_force"; targetPlayerId: string; cardIndex: number; cardId?: string }
  | { kind: "peek_own"; cardIndex: number; cardId?: string }
  | { kind: "peek_opponent"; targetPlayerId: string; targetCardIndex: number; cardId?: string }
  | { kind: "swap_me"; myCardIndex: number; targetPlayerId: string; targetCardIndex: number; myCardId?: string; targetCardId?: string }
  | {
      kind: "swap_others";
      player1Id: string;
      card1Index: number;
      player2Id: string;
      card2Index: number;
      card1Id?: string;
      card2Id?: string;
    };

/** Só avisa o que foge do normal: as 4 cartas iniciais não precisam de legenda. */
export function seatDetail(
  player: Pick<Player, "id" | "hand">,
  skipNextTurnIds: string[] | undefined,
  t: (key: string, vars?: Record<string, string>) => string,
): string | null {
  if (skipNextTurnIds?.includes(player.id)) return t("game.losesNextTurn");
  return player.hand.length > 4 ? t("game.cardCount", { count: String(player.hand.length) }) : null;
}

const DEFAULT_MAX_PLAYERS = 4;

/** Assentos vazios da sala de espera; salas antigas não informam o limite. */
export function emptySeatCount(playerCount: number, maxPlayers?: number | null): number {
  return Math.max(0, (maxPlayers || DEFAULT_MAX_PLAYERS) - playerCount);
}

/** Mensagem "use_ability" que o servidor espera para cada habilidade escolhida no modal. */
export function abilityMessage(action: AbilityAction, myId: string): Record<string, unknown> & { type: "use_ability"; ability: string } {
  switch (action.kind) {
    case "peek_own":
      return { type: "use_ability", ability: "peek_own", targetPlayerId: myId, targetCardIndex: action.cardIndex, targetCardId: action.cardId };
    case "peek_opponent":
      return {
        type: "use_ability",
        ability: "peek_opponent",
        targetPlayerId: action.targetPlayerId,
        targetCardIndex: action.targetCardIndex,
        targetCardId: action.cardId,
      };
    case "swap_me":
      return {
        type: "use_ability",
        ability: "swap",
        targetPlayerId: myId,
        targetCardIndex: action.myCardIndex,
        targetPlayerId2: action.targetPlayerId,
        targetCardIndex3: action.targetCardIndex,
        targetCardId: action.myCardId,
        targetCardId2: action.targetCardId,
      };
    case "swap_others":
      return {
        type: "use_ability",
        ability: "swap",
        targetPlayerId: action.player1Id,
        targetCardIndex: action.card1Index,
        targetPlayerId2: action.player2Id,
        targetCardIndex3: action.card2Index,
        targetCardId: action.card1Id,
        targetCardId2: action.card2Id,
      };
    case "seal":
    case "joker_force":
      return { type: "use_ability", ability: action.kind, targetPlayerId: action.targetPlayerId, targetCardIndex: action.cardIndex, targetCardId: action.cardId };
    case "queen":
    case "king":
    case "wind":
      return { type: "use_ability", ability: action.kind, targetPlayerId: action.targetPlayerId };
    case "jack":
    case "joker_reveal":
      return { type: "use_ability", ability: action.kind };
  }
}

/** Texto embaixo do avatar: a equipe (2 contra 2) e o aviso do assento, quando houver. */
export function seatDetailWithTeam(
  detail: string | null,
  team: 0 | 1 | null | undefined,
  t: (key: string, vars?: Record<string, string>) => string,
): string | null {
  const teamText = team == null ? null : t("teams.seat", { team: team === 0 ? "A" : "B" });
  return [teamText, detail].filter(Boolean).join(" · ") || null;
}
