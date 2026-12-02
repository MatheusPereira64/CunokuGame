import { z } from "zod";
import { api } from "./routes";
import { weekKey, type ScoredResult } from "./competition";
import { getPlayerByToken } from "./rankService";
import {
  addFriend,
  friendNames,
  friendsWeekStandings,
  inviteFriend,
  listFriends,
  mutualFriendIds,
  removeFriend,
  touchPresence,
} from "./friendsService";

const nicknameBody = z.object({ nickname: z.string().min(1).max(40) });
const inviteBody = nicknameBody.extend({ roomCode: z.string().max(8) });
const presenceBody = z.object({ roomCode: z.string().max(8).nullable().optional() });

type Reply = { status: number; body: unknown };
type Result = { error: string; status: number } | object;

function reply(result: Result, okStatus = 200): Reply {
  if ("error" in result) return { status: result.status, body: { message: result.error } };
  return { status: okStatus, body: result };
}

/**
 * Rotas de amigos, iguais no servidor Node e no Worker. Todas exigem a conta do ranking.
 * Devolve null quando o caminho não é de amigos.
 */
export async function handleFriendsApi(args: {
  db: any;
  method: string;
  path: string;
  token: string | null;
  readBody: () => Promise<unknown>;
  /** Resultados da liga na semana (para o ranking entre amigos) */
  getWeekResults: (week: string) => Promise<ScoredResult[]>;
  /** Convite enviado: avisa o amigo por push (app fechado) */
  onInvite?: (friendId: string, fromName: string, roomCode: string) => void;
  now?: Date;
}): Promise<Reply | null> {
  const { db, method, path, token } = args;
  const routes = api.friends;
  const known = [routes.list.path, routes.add.path, routes.remove.path, routes.invite.path, routes.week.path, routes.presence.path];
  if (!known.includes(path)) return null;
  if (!token) return { status: 401, body: { message: "unauthorized" } };
  const me = await getPlayerByToken(db, token);
  if (!me) return { status: 401, body: { message: "unauthorized" } };
  const now = args.now ?? new Date();

  if (method === "GET" && path === routes.list.path) return reply(await listFriends(db, me.id, now));
  if (method === "POST" && path === routes.add.path) {
    return reply(await addFriend(db, me.id, nicknameBody.parse(await args.readBody()).nickname));
  }
  if (method === "POST" && path === routes.remove.path) {
    return reply(await removeFriend(db, me.id, nicknameBody.parse(await args.readBody()).nickname));
  }
  if (method === "POST" && path === routes.invite.path) {
    const body = inviteBody.parse(await args.readBody());
    const room = body.roomCode.toUpperCase();
    const fromName = me.displayName || me.nickname || "";
    return reply(await inviteFriend(db, me.id, body.nickname, room, now, (friendId) => args.onInvite?.(friendId, fromName, room)));
  }
  if (method === "POST" && path === routes.presence.path) {
    const body = presenceBody.parse(await args.readBody());
    return reply(await touchPresence(db, me.id, body.roomCode?.toUpperCase() ?? null, now));
  }
  if (method === "GET" && path === routes.week.path) {
    const week = weekKey(now);
    const friends = await friendNames(db, await mutualFriendIds(db, me.id));
    const rows = friendsWeekStandings({ id: me.id, name: me.displayName || me.nickname || "" }, friends, await args.getWeekResults(week));
    return reply({ week, rows });
  }
  return { status: 405, body: { message: "Method not allowed" } };
}
