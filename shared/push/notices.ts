import type { GameState } from "../schema";
import type { PushNotice } from "./pushStore";

/** "Sua vez": abre a própria sala. */
export function turnNotice(roomCode: string): PushNotice {
  return {
    url: `/game/${roomCode}`,
    tag: `turn-${roomCode}`,
    text: {
      pt: { title: "Sua vez no Cunoku!", body: `Volte para a sala ${roomCode} antes que o tempo acabe.` },
      es: { title: "¡Tu turno en Cunoku!", body: `Vuelve a la sala ${roomCode} antes de que se acabe el tiempo.` },
      en: { title: "Your turn in Cunoku!", body: `Get back to room ${roomCode} before time runs out.` },
    },
  };
}

/** Convite de amigo: abre o link de entrar na sala. */
export function inviteNotice(fromName: string, roomCode: string): PushNotice {
  return {
    url: `/join/${roomCode}`,
    tag: `invite-${roomCode}`,
    text: {
      pt: { title: `${fromName} te chamou para jogar`, body: `Toque para entrar na sala ${roomCode}.` },
      es: { title: `${fromName} te invitó a jugar`, body: `Toca para entrar en la sala ${roomCode}.` },
      en: { title: `${fromName} invited you to play`, body: `Tap to join room ${roomCode}.` },
    },
  };
}

/**
 * Quem deve receber o "sua vez": a pessoa da vez, com conta do ranking, que não está conectada
 * (app fechado). Um aviso por vez: a chave (rodada e assento) evita repetir a cada atualização.
 */
export function turnPushTarget(
  state: GameState,
  connectedIds: readonly string[],
  rankPlayerIds: ReadonlyMap<string, string>,
  lastKey: string | undefined,
): { accountId: string; key: string } | null {
  if (state.winnerId || state.turnPhase !== "draw") return null;
  const player = state.players[state.currentPlayerIndex];
  if (!player || player.isBot || connectedIds.includes(player.id)) return null;
  const accountId = rankPlayerIds.get(player.id);
  if (!accountId) return null;
  const key = `${state.round}:${state.currentPlayerIndex}:${player.id}`;
  return key === lastKey ? null : { accountId, key };
}

/**
 * Chamado a cada estado da partida: se a vez caiu em alguém com o app fechado, manda o push
 * (uma vez por vez). Devolve a promessa do envio, ou null quando não há o que avisar.
 */
export function maybeTurnPush(
  session: { rankPlayerIds: ReadonlyMap<string, string>; lastTurnPush?: string },
  roomCode: string,
  state: GameState,
  connectedIds: readonly string[],
  send: (accountId: string, notice: PushNotice) => Promise<unknown>,
): Promise<unknown> | null {
  const target = turnPushTarget(state, connectedIds, session.rankPlayerIds, session.lastTurnPush);
  if (!target) return null;
  session.lastTurnPush = target.key;
  return send(target.accountId, turnNotice(roomCode)).catch(() => undefined);
}
