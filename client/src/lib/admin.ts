import { api } from "@shared/routes";
import type { AccountSort, AdminAccount, AdminOverview, AdminRoom } from "@shared/adminService";
import { apiUrl } from "./gameServer";
import { getRankToken } from "./rankAuth";

export type { AccountSort, AdminAccount, AdminOverview, AdminRoom };

async function get<T>(path: string): Promise<T> {
  const token = getRankToken();
  if (!token) throw new Error("unauthorized");
  const res = await fetch(apiUrl(path), { headers: { Authorization: `Bearer ${token}` } });
  const body = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (!res.ok) throw new Error(body.message || `HTTP ${res.status}`);
  return body;
}

export const fetchAdminCheck = () => get<{ admin: boolean; playerId: string }>(api.admin.check.path);
export const fetchAdminOverview = () => get<AdminOverview>(api.admin.overview.path);
export const fetchAdminRooms = () => get<{ rooms: AdminRoom[] }>(api.admin.rooms.path);
export const fetchAdminAccounts = (query: string, sort: AccountSort) =>
  get<{ accounts: AdminAccount[] }>(`${api.admin.accounts.path}?${new URLSearchParams({ q: query, sort })}`);

/** "há 5 min", "há 2 dias"… no idioma do jogo. */
export function timeAgo(iso: string | null, language: string, now = Date.now()): string | null {
  if (!iso) return null;
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const fmt = new Intl.RelativeTimeFormat(language, { numeric: "auto" });
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, "second"],
    [3600, "minute"],
    [86_400, "hour"],
    [2_592_000, "day"],
    [31_536_000, "month"],
  ];
  let unitSeconds = 1;
  for (const [limit, unit] of steps) {
    if (Math.abs(seconds) < limit) return fmt.format(Math.round(seconds / unitSeconds), unit);
    unitSeconds = limit;
  }
  return fmt.format(Math.round(seconds / 31_536_000), "year");
}
