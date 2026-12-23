import { sql } from "drizzle-orm";
import { metricsSummary, type MetricsSummary } from "./metrics";
import { usageSummary, type UsageSummary } from "./usageMetrics";
import { ONLINE_WINDOW_MS } from "./friendsService";
import type { GameState } from "./schema";
import { normalizeEmail } from "./rank";
import { countOpenReports } from "./moderationService";

/**
 * Painel de administração: números do jogo, contas e salas em andamento.
 * Só entram as contas listadas em ADMIN_PLAYER_IDS (pelo ID) ou ADMIN_EMAILS (pelo e-mail da conta);
 * sem as variáveis, ninguém entra.
 */

type Row = Record<string, unknown>;

function rowsOf(result: unknown): Row[] {
  if (Array.isArray(result)) return result as Row[];
  return ((result as { rows?: Row[] })?.rows ?? []) as Row[];
}

const DAY_MS = 86_400_000;
/** Sala sem vencedor criada há mais que isso foi abandonada: some do painel. */
export const ACTIVE_ROOM_HOURS = 12;
export const ADMIN_ACCOUNTS_LIMIT = 50;

/** Lê a lista de IDs de administrador ("id1, id2"). */
export function parseAdminIds(raw: string | undefined | null): Set<string> {
  return new Set(
    String(raw ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  );
}

/** As colunas são TIMESTAMP sem fuso, gravadas em UTC: as consultas pedem `AT TIME ZONE 'UTC'` para não virar hora local. */
/** Lê a lista de e-mails de administrador ("a@x.com, b@y.com"), já normalizados. */
export function parseAdminEmails(raw: string | undefined | null): Set<string> {
  const emails = String(raw ?? "")
    .split(",")
    .map((email) => normalizeEmail(email))
    .filter((email): email is string => !!email);
  return new Set(emails);
}

/** Quem pode abrir o painel: pelo ID da conta ou pelo e-mail vinculado a ela. */
export type AdminAccess = { ids: Set<string>; emails: Set<string> };

export function adminAccessFromEnv(env: { ADMIN_PLAYER_IDS?: string; ADMIN_EMAILS?: string }): AdminAccess {
  return { ids: parseAdminIds(env.ADMIN_PLAYER_IDS), emails: parseAdminEmails(env.ADMIN_EMAILS) };
}

export function isAdminAccount(access: AdminAccess, account: { id: string; email?: string | null }): boolean {
  if (access.ids.has(account.id)) return true;
  const email = account.email ? normalizeEmail(account.email) : null;
  return !!email && access.emails.has(email);
}

function iso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

async function countOf(db: any, query: ReturnType<typeof sql>): Promise<number> {
  const [row] = rowsOf(await db.execute(query));
  return Number(row?.n) || 0;
}

export type AdminOverview = {
  accounts: { total: number; withNickname: number; withEmail: number; newThisWeek: number; seenThisWeek: number; onlineNow: number };
  pushDevices: number;
  clubs: number;
  /** Jogadores e clubes com denúncia aberta */
  reports: number;
  rooms: { waiting: number; playing: number };
  metrics: MetricsSummary;
  usage: UsageSummary;
};

export async function adminOverview(db: any, now: Date = new Date()): Promise<AdminOverview> {
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS).toISOString();
  const onlineSince = new Date(now.getTime() - ONLINE_WINDOW_MS).toISOString();
  const [totals] = rowsOf(
    await db.execute(sql`
      SELECT COUNT(*) AS total,
        COUNT(nickname) AS with_nickname,
        COUNT(email) AS with_email,
        COUNT(*) FILTER (WHERE created_at >= ${weekAgo}) AS new_week
      FROM rank_players
    `),
  );
  const rooms = await activeRooms(db, now);
  return {
    accounts: {
      total: Number(totals?.total) || 0,
      withNickname: Number(totals?.with_nickname) || 0,
      withEmail: Number(totals?.with_email) || 0,
      newThisWeek: Number(totals?.new_week) || 0,
      seenThisWeek: await countOf(db, sql`SELECT COUNT(*) AS n FROM rank_presence WHERE last_seen >= ${weekAgo}`),
      onlineNow: await countOf(db, sql`SELECT COUNT(*) AS n FROM rank_presence WHERE last_seen >= ${onlineSince}`),
    },
    pushDevices: await countOf(db, sql`SELECT COUNT(*) AS n FROM rank_push_subs`),
    clubs: await countOf(db, sql`SELECT COUNT(*) AS n FROM rank_clubs`),
    reports: await countOpenReports(db),
    rooms: {
      waiting: rooms.filter((r) => r.status === "waiting").length,
      playing: rooms.filter((r) => r.status === "playing").length,
    },
    metrics: await metricsSummary(db, 30, now),
    usage: await usageSummary(db, 30, now),
  };
}

export type AdminAccount = {
  id: string;
  nickname: string | null;
  displayName: string;
  gamesPlayed: number;
  wins: number;
  hasEmail: boolean;
  suspended: boolean;
  createdAt: string | null;
  lastSeen: string | null;
};

export type AccountSort = "new" | "games" | "seen";

/** Escapa % e _ para a busca por texto não virar curinga. */
function likePattern(query: string): string {
  return `%${query.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export async function adminAccounts(db: any, opts: { query?: string; sort?: AccountSort; limit?: number } = {}): Promise<AdminAccount[]> {
  const query = (opts.query ?? "").trim().slice(0, 40);
  const limit = Math.min(Math.max(Math.floor(opts.limit ?? ADMIN_ACCOUNTS_LIMIT) || ADMIN_ACCOUNTS_LIMIT, 1), 200);
  const like = likePattern(query);
  const filter = query
    ? sql`WHERE LOWER(COALESCE(p.nickname, '')) LIKE ${like} OR LOWER(p.display_name) LIKE ${like} OR p.id = ${query}`
    : sql``;
  const order = {
    new: sql`p.created_at DESC NULLS LAST`,
    games: sql`p.games_played DESC, p.created_at DESC`,
    seen: sql`pr.last_seen DESC NULLS LAST`,
  }[opts.sort ?? "new"] ?? sql`p.created_at DESC NULLS LAST`;
  const rows = rowsOf(
    await db.execute(sql`
      SELECT p.id, p.nickname, p.display_name, p.games_played, p.wins, (p.email IS NOT NULL) AS has_email, (p.suspended_at IS NOT NULL) AS suspended,
        p.created_at AT TIME ZONE 'UTC' AS created_at, pr.last_seen AT TIME ZONE 'UTC' AS last_seen
      FROM rank_players p
      LEFT JOIN rank_presence pr ON pr.player_id = p.id
      ${filter}
      ORDER BY ${order}
      LIMIT ${limit}
    `),
  );
  return rows.map((row) => ({
    id: String(row.id),
    nickname: row.nickname ? String(row.nickname) : null,
    displayName: String(row.display_name ?? ""),
    gamesPlayed: Number(row.games_played) || 0,
    wins: Number(row.wins) || 0,
    hasEmail: row.has_email === true || row.has_email === "t",
    suspended: row.suspended === true || row.suspended === "t",
    createdAt: iso(row.created_at),
    lastSeen: iso(row.last_seen),
  }));
}

export type AdminRoom = {
  code: string;
  status: "waiting" | "playing";
  mode: string;
  createdAt: string | null;
  round: number | null;
  players: { name: string; isBot: boolean }[];
};

function parseState(value: unknown): GameState | null {
  if (!value) return null;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as GameState;
    } catch {
      return null;
    }
  }
  return value as GameState;
}

/** Converte uma linha de `rooms`; null se a partida já acabou. */
export function toAdminRoom(row: Row): AdminRoom | null {
  const state = parseState(row.game_state);
  if (state?.winnerId) return null;
  const started = state ? state.turnPhase !== "waiting" : row.status === "playing";
  return {
    code: String(row.code),
    status: started ? "playing" : "waiting",
    mode: String(row.game_mode ?? "multiplayer"),
    createdAt: iso(row.created_at),
    round: started && state ? state.round : null,
    players: (state?.players ?? []).map((p) => ({ name: p.name, isBot: p.isBot })),
  };
}

/** Salas sem vencedor criadas nas últimas horas, das mais novas às mais antigas. */
export async function activeRooms(db: any, now: Date = new Date()): Promise<AdminRoom[]> {
  const since = new Date(now.getTime() - ACTIVE_ROOM_HOURS * 3_600_000).toISOString();
  const rows = rowsOf(
    await db.execute(sql`
      SELECT code, status, game_mode, created_at AT TIME ZONE 'UTC' AS created_at, game_state FROM rooms
      WHERE created_at >= ${since} AND game_mode <> 'daily'
      ORDER BY created_at DESC
      LIMIT 200
    `),
  );
  return rows.map(toAdminRoom).filter((room): room is AdminRoom => room !== null);
}
