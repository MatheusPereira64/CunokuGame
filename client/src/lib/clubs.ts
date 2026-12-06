import { api } from "@shared/routes";
import type { ClubView, ClubsWeekRow } from "@shared/clubsService";
import { apiUrl } from "./gameServer";
import { getRankToken } from "./rankAuth";

export type { ClubView, ClubsWeekRow };
export type { ClubMember } from "@shared/clubsService";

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

const post = <T>(path: string, body: unknown = {}) => call<T>(path, { method: "POST", body: JSON.stringify(body) });

export const fetchMyClub = () => call<{ club: ClubView | null }>(api.clubs.mine.path);
export const fetchClubsWeek = () => call<{ week: string; rows: ClubsWeekRow[] }>(api.clubs.week.path);
export const createClub = (name: string) => post<{ code: string }>(api.clubs.create.path, { name });
export const joinClub = (code: string) => post<{ ok: true }>(api.clubs.join.path, { code });
export const leaveClub = () => post<{ ok: true }>(api.clubs.leave.path);
export const kickClubMember = (nickname: string) => post<{ ok: true }>(api.clubs.kick.path, { nickname });

/** Mensagens de erro do servidor que têm texto próprio. */
export const CLUB_ERRORS: Record<string, string> = {
  club_name_invalid: "clubs.error.name",
  club_name_taken: "clubs.error.nameTaken",
  club_already_member: "clubs.error.already",
  club_not_found: "clubs.error.notFound",
  club_full: "clubs.error.full",
  nickname_required: "clubs.error.nickname",
};
