import { api } from "@shared/routes";
import type { ClubView, ClubsWeekRow } from "@shared/clubsService";
import { accountCall as call, accountPost as post } from "./accountApi";

export type { ClubView, ClubsWeekRow };
export type { ClubMember } from "@shared/clubsService";

export const fetchMyClub = () => call<{ club: ClubView | null }>(api.clubs.mine.path);
export const fetchClubsWeek = () => call<{ week: string; rows: ClubsWeekRow[] }>(api.clubs.week.path);
export const createClub = (name: string) => post<{ code: string }>(api.clubs.create.path, { name });
export const joinClub = (code: string) => post<{ ok: true }>(api.clubs.join.path, { code });
export const leaveClub = () => post<{ ok: true }>(api.clubs.leave.path);
export const kickClubMember = (nickname: string) => post<{ ok: true }>(api.clubs.kick.path, { nickname });

/** Mensagens de erro do servidor que têm texto próprio. */
export const CLUB_ERRORS: Record<string, string> = {
  club_name_invalid: "clubs.error.name",
  name_not_allowed: "moderation.nameNotAllowed",
  club_name_taken: "clubs.error.nameTaken",
  club_already_member: "clubs.error.already",
  club_not_found: "clubs.error.notFound",
  club_full: "clubs.error.full",
  nickname_required: "clubs.error.nickname",
};
