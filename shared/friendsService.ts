import { sql, type SQL } from "drizzle-orm";
import { aggregateLeague, type ScoredResult } from "./competition";
import { normalizeNickname, rankFromWins, type RankTier } from "./rank";

/**
 * Amigos entre contas do ranking. Adicionar é um pedido; vira amizade quando o outro
 * adiciona de volta. Só amigos mútuos veem se o outro está online, em que sala está,
 * trocam convites e aparecem no ranking da semana um do outro.
 */
export const FRIENDS_TABLES_SQL: readonly SQL[] = [
  sql`
    CREATE TABLE IF NOT EXISTS rank_friends (
      player_id TEXT NOT NULL,
      friend_id TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW(),
      PRIMARY KEY (player_id, friend_id)
    )
  `,
  sql`CREATE INDEX IF NOT EXISTS rank_friends_friend_idx ON rank_friends (friend_id)`,
  sql`
    CREATE TABLE IF NOT EXISTS rank_presence (
      player_id TEXT PRIMARY KEY,
      last_seen TIMESTAMP NOT NULL,
      room_code TEXT
    )
  `,
  sql`
    CREATE TABLE IF NOT EXISTS rank_invites (
      id SERIAL PRIMARY KEY,
      from_id TEXT NOT NULL,
      to_id TEXT NOT NULL,
      room_code TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `,
  sql`CREATE INDEX IF NOT EXISTS rank_invites_to_idx ON rank_invites (to_id)`,
];

/** Online = o app avisou nos últimos 2 minutos (ele avisa a cada minuto). */
export const ONLINE_WINDOW_MS = 2 * 60_000;
/** Convite que ninguém abriu some depois de 10 minutos. */
export const INVITE_TTL_MS = 10 * 60_000;
/** Limite de amigos por conta, para a lista e as consultas continuarem leves. */
export const MAX_FRIENDS = 100;

type Db = { execute: (query: SQL) => Promise<unknown> };
type Row = Record<string, unknown>;
type Fail = { error: string; status: number };

function rowsOf(result: unknown): Row[] {
  if (Array.isArray(result)) return result as Row[];
  return ((result as { rows?: Row[] })?.rows ?? []) as Row[];
}

export type FriendPerson = {
  nickname: string;
  displayName: string;
  iconId: string;
  accent: string;
  rank: Exclude<RankTier, "entity">;
};

export type FriendView = FriendPerson & {
  online: boolean;
  /** Sala de espera em que o amigo está agora (só se online) */
  roomCode: string | null;
};

export type FriendsList = {
  friends: FriendView[];
  /** Pediram amizade a você e você ainda não aceitou */
  incoming: FriendPerson[];
  /** Você pediu e a pessoa ainda não aceitou */
  outgoing: FriendPerson[];
};

export type FriendInvite = { from: FriendPerson; roomCode: string };

function person(row: Row): FriendPerson {
  return {
    nickname: String(row.nickname ?? ""),
    displayName: String(row.display_name || row.nickname || ""),
    iconId: String(row.icon_id ?? "spade"),
    accent: String(row.accent ?? "indigo"),
    rank: rankFromWins(Number(row.wins) || 0),
  };
}

async function idByNickname(db: Db, nickname: string): Promise<string | null> {
  const wanted = normalizeNickname(nickname.replace(/^@/, ""));
  if (!wanted) return null;
  const [row] = rowsOf(await db.execute(sql`SELECT id FROM rank_players WHERE nickname = ${wanted} LIMIT 1`));
  return row ? String(row.id) : null;
}

async function isMutual(db: Db, a: string, b: string): Promise<boolean> {
  const rows = rowsOf(
    await db.execute(sql`
      SELECT 1 FROM rank_friends f1 JOIN rank_friends f2 ON f2.player_id = f1.friend_id AND f2.friend_id = f1.player_id
      WHERE f1.player_id = ${a} AND f1.friend_id = ${b} LIMIT 1
    `),
  );
  return rows.length > 0;
}

/** Quem bloqueou quem entre duas contas. */
async function blockBetween(db: Db, me: string, other: string): Promise<"mine" | "theirs" | null> {
  const rows = rowsOf(
    await db.execute(sql`
      SELECT player_id FROM rank_blocks
      WHERE (player_id = ${me} AND blocked_id = ${other}) OR (player_id = ${other} AND blocked_id = ${me})
    `),
  );
  if (rows.some((r) => String(r.player_id) === me)) return "mine";
  return rows.length > 0 ? "theirs" : null;
}

/** Pede amizade pelo @usuário; se a pessoa já tinha pedido, vira amizade na hora. */
export async function addFriend(db: Db, me: string, nickname: string): Promise<{ status: "requested" | "friends" } | Fail> {
  const friendId = await idByNickname(db, nickname);
  if (!friendId) return { error: "friend_not_found", status: 404 };
  if (friendId === me) return { error: "friend_self", status: 400 };
  const block = await blockBetween(db, me, friendId);
  if (block === "mine") return { error: "friend_blocked", status: 409 };
  // Quem foi bloqueado não fica sabendo: para ele, a conta não aparece
  if (block === "theirs") return { error: "friend_not_found", status: 404 };
  const [count] = rowsOf(await db.execute(sql`SELECT COUNT(*) AS n FROM rank_friends WHERE player_id = ${me}`));
  if (Number(count?.n) >= MAX_FRIENDS) return { error: "friend_limit", status: 400 };
  await db.execute(sql`INSERT INTO rank_friends (player_id, friend_id) VALUES (${me}, ${friendId}) ON CONFLICT DO NOTHING`);
  return { status: (await isMutual(db, me, friendId)) ? "friends" : "requested" };
}

/** Desfaz a amizade (ou recusa/cancela um pedido) nos dois sentidos. */
export async function removeFriend(db: Db, me: string, nickname: string): Promise<{ ok: true } | Fail> {
  const friendId = await idByNickname(db, nickname);
  if (!friendId) return { error: "friend_not_found", status: 404 };
  await db.execute(sql`
    DELETE FROM rank_friends WHERE (player_id = ${me} AND friend_id = ${friendId}) OR (player_id = ${friendId} AND friend_id = ${me})
  `);
  return { ok: true };
}

export async function listFriends(db: Db, me: string, now: Date = new Date()): Promise<FriendsList> {
  const since = new Date(now.getTime() - ONLINE_WINDOW_MS);
  const rows = rowsOf(
    await db.execute(sql`
      SELECT p.id, p.nickname, p.display_name, p.icon_id, p.accent, p.wins,
        EXISTS (SELECT 1 FROM rank_friends o WHERE o.player_id = ${me} AND o.friend_id = p.id) AS i_added,
        EXISTS (SELECT 1 FROM rank_friends o WHERE o.player_id = p.id AND o.friend_id = ${me}) AS added_me,
        COALESCE(pr.last_seen >= ${since.toISOString()}, false) AS online, pr.room_code
      FROM rank_players p
      LEFT JOIN rank_presence pr ON pr.player_id = p.id
      WHERE p.id IN (
        SELECT friend_id FROM rank_friends WHERE player_id = ${me}
        UNION SELECT player_id FROM rank_friends WHERE friend_id = ${me}
      ) AND p.nickname IS NOT NULL
      ORDER BY p.nickname
    `),
  );
  const list: FriendsList = { friends: [], incoming: [], outgoing: [] };
  for (const row of rows) {
    const iAdded = row.i_added === true || row.i_added === "t";
    const addedMe = row.added_me === true || row.added_me === "t";
    if (iAdded && addedMe) {
      // Comparado no próprio banco: a coluna não guarda fuso, e ler a hora no JS mudaria o horário
      const online = row.online === true || row.online === "t";
      list.friends.push({ ...person(row), online, roomCode: online && row.room_code ? String(row.room_code) : null });
    } else if (addedMe) list.incoming.push(person(row));
    else list.outgoing.push(person(row));
  }
  // Online primeiro, depois por nome
  list.friends.sort((a, b) => Number(b.online) - Number(a.online) || a.nickname.localeCompare(b.nickname));
  return list;
}

const ROOM_CODE = /^[A-Z0-9]{4}$/;

/**
 * O app avisa que está aberto (e em qual sala de espera). Devolve os convites recebidos,
 * que são entregues uma vez só.
 */
export async function touchPresence(db: Db, me: string, roomCode: string | null, now: Date = new Date()): Promise<{ invites: FriendInvite[] }> {
  const room = roomCode && ROOM_CODE.test(roomCode) ? roomCode : null;
  await db.execute(sql`
    INSERT INTO rank_presence (player_id, last_seen, room_code) VALUES (${me}, ${now.toISOString()}, ${room})
    ON CONFLICT (player_id) DO UPDATE SET last_seen = ${now.toISOString()}, room_code = ${room}
  `);
  const fresh = new Date(now.getTime() - INVITE_TTL_MS);
  const rows = rowsOf(
    await db.execute(sql`
      DELETE FROM rank_invites WHERE to_id = ${me}
      RETURNING from_id, room_code, (created_at >= ${fresh.toISOString()}) AS fresh
    `),
  ).filter((r) => r.fresh === true || r.fresh === "t");
  if (rows.length === 0) return { invites: [] };
  const fromIds = Array.from(new Set(rows.map((r) => String(r.from_id))));
  const people = new Map<string, FriendPerson>();
  for (const id of fromIds) {
    const [p] = rowsOf(await db.execute(sql`SELECT nickname, display_name, icon_id, accent, wins FROM rank_players WHERE id = ${id}`));
    if (p) people.set(id, person(p));
  }
  return {
    invites: rows.flatMap((r) => {
      const from = people.get(String(r.from_id));
      return from ? [{ from, roomCode: String(r.room_code) }] : [];
    }),
  };
}

/** Chama um amigo (mútuo) para a sua sala. */
export async function inviteFriend(
  db: Db,
  me: string,
  nickname: string,
  roomCode: string,
  now: Date = new Date(),
  /** Convite gravado: o chamador manda o push para o amigo */
  onSent?: (friendId: string) => void,
): Promise<{ ok: true } | Fail> {
  if (!ROOM_CODE.test(roomCode)) return { error: "invalid_room", status: 400 };
  const friendId = await idByNickname(db, nickname);
  if (!friendId) return { error: "friend_not_found", status: 404 };
  if (!(await isMutual(db, me, friendId))) return { error: "not_friends", status: 403 };
  // Um convite pendente por amigo e sala: tocar de novo não enche a caixa dele
  await db.execute(sql`DELETE FROM rank_invites WHERE from_id = ${me} AND to_id = ${friendId} AND room_code = ${roomCode}`);
  await db.execute(
    sql`INSERT INTO rank_invites (from_id, to_id, room_code, created_at) VALUES (${me}, ${friendId}, ${roomCode}, ${now.toISOString()})`,
  );
  onSent?.(friendId);
  return { ok: true };
}

/** Ids dos amigos mútuos, para o ranking da semana. */
export async function mutualFriendIds(db: Db, me: string): Promise<string[]> {
  const rows = rowsOf(
    await db.execute(sql`
      SELECT f1.friend_id FROM rank_friends f1
      JOIN rank_friends f2 ON f2.player_id = f1.friend_id AND f2.friend_id = f1.player_id
      WHERE f1.player_id = ${me}
    `),
  );
  return rows.map((r) => String(r.friend_id));
}

export type FriendsWeekRow = { rank: number; name: string; points: number; wins: number; games: number; me: boolean };

/** Liga da semana só entre você e seus amigos. Quem não jogou ainda aparece com 0. */
export function friendsWeekStandings(
  me: { id: string; name: string },
  friends: { id: string; name: string }[],
  weekRows: ScoredResult[],
): FriendsWeekRow[] {
  const ids = new Set([me.id, ...friends.map((f) => f.id)]);
  const played = aggregateLeague(weekRows.filter((r) => ids.has(r.rankPlayerId)));
  const seen = new Set(played.map((s) => s.rankPlayerId));
  const idle = [me, ...friends]
    .filter((p) => !seen.has(p.id))
    .map((p) => ({ rankPlayerId: p.id, name: p.name, points: 0, wins: 0, games: 0 }));
  return [...played, ...idle].map((s, i) => ({
    rank: i + 1,
    name: s.name,
    points: s.points,
    wins: s.wins,
    games: s.games,
    me: s.rankPlayerId === me.id,
  }));
}

/** Nome de exibição dos amigos mútuos (para quem ainda não jogou na semana). */
export async function friendNames(db: Db, ids: string[]): Promise<{ id: string; name: string }[]> {
  const out: { id: string; name: string }[] = [];
  for (const id of ids) {
    const [p] = rowsOf(await db.execute(sql`SELECT display_name, nickname FROM rank_players WHERE id = ${id}`));
    if (p) out.push({ id, name: String(p.display_name || p.nickname || "") });
  }
  return out;
}
