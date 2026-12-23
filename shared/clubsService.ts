import { sql, type SQL } from "drizzle-orm";
import { aggregateLeague, type ScoredResult } from "./competition";
import { ONLINE_WINDOW_MS, type FriendPerson } from "./friendsService";
import { normalizeNickname, rankFromWins } from "./rank";
import { isOffensiveName } from "./nameFilter";
import { randomInt } from "./secureRandom";

/**
 * Clubes: grupos de contas do ranking que somam os pontos da liga da semana.
 * Cada conta fica em um clube só; entra-se pelo código que o dono compartilha.
 */
export const CLUBS_TABLES_SQL: readonly SQL[] = [
  sql`
    CREATE TABLE IF NOT EXISTS rank_clubs (
      id SERIAL PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS rank_clubs_name_idx ON rank_clubs (LOWER(name))`,
  sql`
    CREATE TABLE IF NOT EXISTS rank_club_members (
      player_id TEXT PRIMARY KEY,
      club_id INTEGER NOT NULL,
      joined_at TIMESTAMP DEFAULT NOW()
    )
  `,
  sql`CREATE INDEX IF NOT EXISTS rank_club_members_club_idx ON rank_club_members (club_id)`,
];

/** Clube cheio a partir daqui: a lista e o ranking da semana continuam leves. */
export const MAX_CLUB_MEMBERS = 30;
/** Clubes no ranking da semana. */
export const CLUBS_TOP_N = 20;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CLUB_CODE = /^[A-HJ-NP-Z2-9]{6}$/;

type Db = { execute: (query: SQL) => Promise<unknown> };
type Row = Record<string, unknown>;
type Fail = { error: string; status: number };

function rowsOf(result: unknown): Row[] {
  if (Array.isArray(result)) return result as Row[];
  return ((result as { rows?: Row[] })?.rows ?? []) as Row[];
}

const truthy = (v: unknown) => v === true || v === "t";

/** Nome do clube: 3 a 24 letras, números, espaço e - _ ' . (espaços repetidos viram um). */
export function normalizeClubName(raw: string): string | null {
  const name = raw.normalize("NFC").trim().replace(/\s+/g, " ");
  if (name.length < 3 || name.length > 24) return null;
  return CLUB_NAME_CHARS.test(name) ? name : null;
}
// Letras de qualquer idioma (\p{L}); pelo construtor porque o alvo do TS não aceita a flag u no literal
const CLUB_NAME_CHARS = new RegExp("^[\\p{L}\\p{N} _\\-'.]+$", "u");

export function newClubCode(random: (max: number) => number = randomInt): string {
  return Array.from({ length: 6 }, () => CODE_ALPHABET[random(CODE_ALPHABET.length)]).join("");
}

export type ClubMember = FriendPerson & {
  online: boolean;
  owner: boolean;
  me: boolean;
  points: number;
  wins: number;
  games: number;
};

export type ClubView = {
  name: string;
  code: string;
  isOwner: boolean;
  members: ClubMember[];
  /** Soma dos pontos da liga dos membros nesta semana */
  weekPoints: number;
  /** Posição no ranking de clubes da semana (null sem pontos) */
  weekRank: number | null;
};

export type ClubsWeekRow = { rank: number; name: string; members: number; points: number; mine: boolean };

async function clubIdOf(db: Db, playerId: string): Promise<number | null> {
  const [row] = rowsOf(await db.execute(sql`SELECT club_id FROM rank_club_members WHERE player_id = ${playerId}`));
  return row ? Number(row.club_id) : null;
}

export async function createClub(
  db: Db,
  me: string,
  rawName: string,
  random: (max: number) => number = randomInt,
): Promise<{ code: string } | Fail> {
  const name = normalizeClubName(rawName);
  if (!name) return { error: "club_name_invalid", status: 400 };
  if (isOffensiveName(name)) return { error: "name_not_allowed", status: 400 };
  if ((await clubIdOf(db, me)) != null) return { error: "club_already_member", status: 409 };
  const [taken] = rowsOf(await db.execute(sql`SELECT 1 FROM rank_clubs WHERE LOWER(name) = LOWER(${name}) LIMIT 1`));
  if (taken) return { error: "club_name_taken", status: 409 };
  // Código curto e aleatório; numa colisão (rara) tenta outro
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newClubCode(random);
    const [row] = rowsOf(
      await db.execute(sql`
        INSERT INTO rank_clubs (code, name, owner_id) VALUES (${code}, ${name}, ${me})
        ON CONFLICT DO NOTHING RETURNING id
      `),
    );
    if (!row) continue;
    await db.execute(sql`INSERT INTO rank_club_members (player_id, club_id) VALUES (${me}, ${Number(row.id)})`);
    return { code };
  }
  return { error: "club_code_busy", status: 503 };
}

export async function joinClub(db: Db, me: string, rawCode: string): Promise<{ ok: true } | Fail> {
  const code = rawCode.trim().toUpperCase();
  if (!CLUB_CODE.test(code)) return { error: "club_not_found", status: 404 };
  if ((await clubIdOf(db, me)) != null) return { error: "club_already_member", status: 409 };
  const [club] = rowsOf(await db.execute(sql`SELECT id FROM rank_clubs WHERE code = ${code}`));
  if (!club) return { error: "club_not_found", status: 404 };
  const clubId = Number(club.id);
  const [count] = rowsOf(await db.execute(sql`SELECT COUNT(*) AS n FROM rank_club_members WHERE club_id = ${clubId}`));
  if (Number(count?.n) >= MAX_CLUB_MEMBERS) return { error: "club_full", status: 409 };
  await db.execute(sql`INSERT INTO rank_club_members (player_id, club_id) VALUES (${me}, ${clubId}) ON CONFLICT DO NOTHING`);
  return { ok: true };
}

/** Sai do clube. Se o dono sai, o membro mais antigo assume; o último a sair apaga o clube. */
export async function leaveClub(db: Db, me: string): Promise<{ ok: true } | Fail> {
  const clubId = await clubIdOf(db, me);
  if (clubId == null) return { error: "club_not_member", status: 404 };
  await db.execute(sql`DELETE FROM rank_club_members WHERE player_id = ${me}`);
  const [next] = rowsOf(
    await db.execute(sql`SELECT player_id FROM rank_club_members WHERE club_id = ${clubId} ORDER BY joined_at, player_id LIMIT 1`),
  );
  if (!next) {
    await db.execute(sql`DELETE FROM rank_clubs WHERE id = ${clubId}`);
  } else {
    await db.execute(sql`UPDATE rank_clubs SET owner_id = ${String(next.player_id)} WHERE id = ${clubId} AND owner_id = ${me}`);
  }
  return { ok: true };
}

/** O dono tira alguém do clube pelo @usuário. */
export async function kickMember(db: Db, me: string, nickname: string): Promise<{ ok: true } | Fail> {
  const clubId = await clubIdOf(db, me);
  if (clubId == null) return { error: "club_not_member", status: 404 };
  const [club] = rowsOf(await db.execute(sql`SELECT owner_id FROM rank_clubs WHERE id = ${clubId}`));
  if (String(club?.owner_id) !== me) return { error: "club_not_owner", status: 403 };
  const wanted = normalizeNickname(nickname.replace(/^@/, ""));
  const [target] = wanted ? rowsOf(await db.execute(sql`SELECT id FROM rank_players WHERE nickname = ${wanted}`)) : [];
  if (!target || String(target.id) === me) return { error: "club_member_not_found", status: 404 };
  await db.execute(sql`DELETE FROM rank_club_members WHERE player_id = ${String(target.id)} AND club_id = ${clubId}`);
  return { ok: true };
}

/** Pontos da semana somados por clube, do maior para o menor. */
async function clubTotals(db: Db, weekRows: ScoredResult[]): Promise<{ clubId: number; name: string; members: number; points: number }[]> {
  const clubs = rowsOf(
    await db.execute(sql`
      SELECT c.id, c.name, COUNT(m.player_id) AS members FROM rank_clubs c
      JOIN rank_club_members m ON m.club_id = c.id GROUP BY c.id, c.name
    `),
  );
  const memberships = rowsOf(await db.execute(sql`SELECT player_id, club_id FROM rank_club_members`));
  const clubOf = new Map(memberships.map((m) => [String(m.player_id), Number(m.club_id)]));
  const points = new Map<number, number>();
  for (const row of weekRows) {
    const clubId = clubOf.get(row.rankPlayerId);
    if (clubId != null) points.set(clubId, (points.get(clubId) ?? 0) + row.points);
  }
  return clubs
    .map((c) => ({ clubId: Number(c.id), name: String(c.name), members: Number(c.members), points: points.get(Number(c.id)) ?? 0 }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
}

export async function clubsWeekStandings(db: Db, me: string, weekRows: ScoredResult[]): Promise<ClubsWeekRow[]> {
  const mine = await clubIdOf(db, me);
  return (await clubTotals(db, weekRows))
    .filter((c) => c.points > 0)
    .slice(0, CLUBS_TOP_N)
    .map((c, i) => ({ rank: i + 1, name: c.name, members: c.members, points: c.points, mine: c.clubId === mine }));
}

/** O seu clube, com os membros ordenados pelos pontos da semana. */
export async function myClub(db: Db, me: string, weekRows: ScoredResult[], now: Date = new Date()): Promise<{ club: ClubView | null }> {
  const clubId = await clubIdOf(db, me);
  if (clubId == null) return { club: null };
  const [club] = rowsOf(await db.execute(sql`SELECT name, code, owner_id FROM rank_clubs WHERE id = ${clubId}`));
  if (!club) return { club: null };
  const since = new Date(now.getTime() - ONLINE_WINDOW_MS);
  const rows = rowsOf(
    await db.execute(sql`
      SELECT p.id, p.nickname, p.display_name, p.icon_id, p.accent, p.wins,
        COALESCE(pr.last_seen >= ${since.toISOString()}, false) AS online
      FROM rank_club_members m
      JOIN rank_players p ON p.id = m.player_id
      LEFT JOIN rank_presence pr ON pr.player_id = p.id
      WHERE m.club_id = ${clubId}
    `),
  );
  const ids = new Set(rows.map((r) => String(r.id)));
  const week = new Map(aggregateLeague(weekRows.filter((r) => ids.has(r.rankPlayerId))).map((s) => [s.rankPlayerId, s]));
  const members: ClubMember[] = rows.map((r) => {
    const id = String(r.id);
    const s = week.get(id);
    return {
      nickname: String(r.nickname ?? ""),
      displayName: String(r.display_name || r.nickname || ""),
      iconId: String(r.icon_id ?? "spade"),
      accent: String(r.accent ?? "indigo"),
      rank: rankFromWins(Number(r.wins) || 0),
      online: truthy(r.online),
      owner: id === String(club.owner_id),
      me: id === me,
      points: s?.points ?? 0,
      wins: s?.wins ?? 0,
      games: s?.games ?? 0,
    };
  });
  members.sort((a, b) => b.points - a.points || b.wins - a.wins || a.displayName.localeCompare(b.displayName));
  const weekPoints = members.reduce((sum, m) => sum + m.points, 0);
  const ranked = (await clubTotals(db, weekRows)).filter((c) => c.points > 0);
  const position = ranked.findIndex((c) => c.clubId === clubId);
  return {
    club: {
      name: String(club.name),
      code: String(club.code),
      isOwner: String(club.owner_id) === me,
      members,
      weekPoints,
      weekRank: position >= 0 ? position + 1 : null,
    },
  };
}
