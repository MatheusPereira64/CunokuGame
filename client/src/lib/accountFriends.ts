import { api } from "@shared/routes";
import type { FriendInvite, FriendsList, FriendsWeekRow } from "@shared/friendsService";
import { apiUrl } from "./gameServer";
import { getRankToken } from "./rankAuth";

export type { FriendInvite, FriendsList, FriendsWeekRow };
export type { FriendView, FriendPerson } from "@shared/friendsService";

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getRankToken();
  if (!token) throw new Error("unauthorized");
  const res = await fetch(apiUrl(path), {
    ...init,
    headers: { "content-type": "application/json", Authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (!res.ok) throw new Error(body.message || `HTTP ${res.status}`);
  return body;
}

const post = <T>(path: string, body: unknown) => call<T>(path, { method: "POST", body: JSON.stringify(body) });

export const fetchFriends = () => call<FriendsList>(api.friends.list.path);
export const fetchFriendsWeek = () => call<{ week: string; rows: FriendsWeekRow[] }>(api.friends.week.path);
export const addFriend = (nickname: string) => post<{ status: "requested" | "friends" }>(api.friends.add.path, { nickname });
export const removeFriend = (nickname: string) => post<{ ok: true }>(api.friends.remove.path, { nickname });
export const inviteFriend = (nickname: string, roomCode: string) => post<{ ok: true }>(api.friends.invite.path, { nickname, roomCode });
export const sendPresence = (roomCode: string | null) => post<{ invites: FriendInvite[] }>(api.friends.presence.path, { roomCode });

/** Sala de espera online em que o jogador está, pelo endereço (/game/ABCD, sem ser espectador nem offline). */
export function waitingRoomFromLocation(pathname: string, search: string): string | null {
  const match = /^\/game\/([A-Z0-9]{4})$/.exec(pathname);
  if (!match || new URLSearchParams(search).has("watch")) return null;
  return match[1]!;
}

/** Mensagens de erro do servidor que têm texto próprio. */
export const FRIEND_ERRORS: Record<string, string> = {
  friend_not_found: "friendsAcc.error.notFound",
  friend_self: "friendsAcc.error.self",
  friend_limit: "friendsAcc.error.limit",
  not_friends: "friendsAcc.error.notFriends",
};
