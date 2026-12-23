import { sql, type SQL } from "drizzle-orm";
import { leaveClub } from "./clubsService";
import { rankFromWins, normalizeNickname } from "./rank";
import { isReportReason, type ReportReason } from "./reportReasons";
import type { FriendPerson } from "./friendsService";

/**
 * Denúncias, bloqueios e punições, iguais no servidor Node e no Worker.
 * Denunciar funciona para qualquer pessoa numa mesa online; no perfil e no clube, só com conta.
 * O bloqueio fica guardado entre contas; sem conta, vale para aquela mesa, no aparelho.
 */
export const MODERATION_TABLES_SQL: readonly SQL[] = [
  sql`ALTER TABLE rank_players ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMP`,
  sql`
    CREATE TABLE IF NOT EXISTS rank_blocks (
      id SERIAL PRIMARY KEY,
      player_id TEXT NOT NULL,
      blocked_id TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW(),
      UNIQUE (player_id, blocked_id)
    )
  `,
  sql`CREATE INDEX IF NOT EXISTS rank_blocks_blocked_idx ON rank_blocks (blocked_id)`,
  sql`
    CREATE TABLE IF NOT EXISTS rank_reports (
      id SERIAL PRIMARY KEY,
      kind TEXT NOT NULL,
      target_key TEXT NOT NULL,
      target_name TEXT NOT NULL,
      reporter_key TEXT NOT NULL,
      reason TEXT NOT NULL,
      room_code TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      resolved_at TIMESTAMP
    )
  `,
  // A mesma pessoa denunciando o mesmo alvo de novo não conta duas vezes
  sql`CREATE UNIQUE INDEX IF NOT EXISTS rank_reports_once_idx ON rank_reports (reporter_key, kind, target_key) WHERE resolved_at IS NULL`,
  sql`CREATE INDEX IF NOT EXISTS rank_reports_target_idx ON rank_reports (kind, target_key)`,
];

/** Conta, convidado (só tem o nome e a sala) ou clube. */
export type ReportKind = "account" | "guest" | "club";

/** Denúncias somem depois deste prazo, resolvidas ou não. A política de privacidade cita o mesmo número. */
export const REPORT_RETENTION_DAYS = 90;
/** Por conta, por dia: segura quem tenta encher o painel. */
export const MAX_REPORTS_PER_DAY = 20;
export const MAX_BLOCKS = 200;
const DAY_MS = 86_400_000;

type Db = { execute: (query: SQL) => Promise<unknown> };
type Row = Record<string, unknown>;
type Fail = { error: string; status: number };

function rowsOf(result: unknown): Row[] {
  if (Array.isArray(result)) return result as Row[];
  return ((result as { rows?: Row[] })?.rows ?? []) as Row[];
}

async function accountByNickname(db: Db, nickname: string): Promise<{ id: string; name: string } | null> {
  const wanted = normalizeNickname(nickname.replace(/^@/, ""));
  if (!wanted) return null;
  const [row] = rowsOf(await db.execute(sql`SELECT id, nickname, display_name FROM rank_players WHERE nickname = ${wanted}`));
  return row ? { id: String(row.id), name: String(row.display_name || row.nickname) } : null;
}

// --- Denúncias ---------------------------------------------------------------

export type NewReport = {
  kind: ReportKind;
  targetKey: string;
  targetName: string;
  reporterKey: string;
  reason: ReportReason;
  roomCode?: string | null;
};

export async function saveReport(db: Db, report: NewReport): Promise<void> {
  await db.execute(sql`
    INSERT INTO rank_reports (kind, target_key, target_name, reporter_key, reason, room_code)
    VALUES (${report.kind}, ${report.targetKey}, ${report.targetName.slice(0, 40)}, ${report.reporterKey}, ${report.reason}, ${report.roomCode ?? null})
    ON CONFLICT DO NOTHING
  `);
}

async function reachedDailyLimit(db: Db, me: string, now: Date): Promise<boolean> {
  const since = new Date(now.getTime() - DAY_MS).toISOString();
  const [row] = rowsOf(await db.execute(sql`SELECT COUNT(*) AS n FROM rank_reports WHERE reporter_key = ${me} AND created_at >= ${since}`));
  return Number(row?.n) >= MAX_REPORTS_PER_DAY;
}

/** Denúncia feita no perfil público. */
export async function reportAccount(db: Db, me: string, nickname: string, reason: ReportReason, now = new Date()): Promise<{ ok: true } | Fail> {
  const target = await accountByNickname(db, nickname);
  if (!target) return { error: "player_not_found", status: 404 };
  if (target.id === me) return { error: "report_self", status: 400 };
  if (await reachedDailyLimit(db, me, now)) return { error: "report_limit", status: 429 };
  await saveReport(db, { kind: "account", targetKey: target.id, targetName: target.name, reporterKey: me, reason });
  return { ok: true };
}

/** Denúncia do nome de um clube, pelo ranking da semana. */
export async function reportClub(db: Db, me: string, name: string, now = new Date()): Promise<{ ok: true } | Fail> {
  const [club] = rowsOf(await db.execute(sql`SELECT id, name FROM rank_clubs WHERE LOWER(name) = LOWER(${name.trim()})`));
  if (!club) return { error: "club_not_found", status: 404 };
  if (await reachedDailyLimit(db, me, now)) return { error: "report_limit", status: 429 };
  await saveReport(db, { kind: "club", targetKey: String(club.id), targetName: String(club.name), reporterKey: me, reason: "name" });
  return { ok: true };
}

export async function purgeOldReports(db: Db, now = new Date()): Promise<void> {
  // Num banco novo, a limpeza diária pode rodar antes de a tabela existir
  const [table] = rowsOf(await db.execute(sql`SELECT to_regclass('rank_reports') IS NOT NULL AS ok`));
  if (!table?.ok) return;
  const before = new Date(now.getTime() - REPORT_RETENTION_DAYS * DAY_MS).toISOString();
  await db.execute(sql`DELETE FROM rank_reports WHERE created_at < ${before}`);
}

// --- Bloqueios ---------------------------------------------------------------

/** Bloquear desfaz a amizade e os convites dos dois lados. */
export async function blockAccount(db: Db, me: string, blockedId: string): Promise<{ ok: true } | Fail> {
  if (blockedId === me) return { error: "block_self", status: 400 };
  const [count] = rowsOf(await db.execute(sql`SELECT COUNT(*) AS n FROM rank_blocks WHERE player_id = ${me}`));
  if (Number(count?.n) >= MAX_BLOCKS) return { error: "block_limit", status: 400 };
  await db.execute(sql`INSERT INTO rank_blocks (player_id, blocked_id) VALUES (${me}, ${blockedId}) ON CONFLICT DO NOTHING`);
  await db.execute(sql`
    DELETE FROM rank_friends WHERE (player_id = ${me} AND friend_id = ${blockedId}) OR (player_id = ${blockedId} AND friend_id = ${me})
  `);
  await db.execute(sql`
    DELETE FROM rank_invites WHERE (from_id = ${me} AND to_id = ${blockedId}) OR (from_id = ${blockedId} AND to_id = ${me})
  `);
  return { ok: true };
}

export async function blockByNickname(db: Db, me: string, nickname: string): Promise<{ ok: true } | Fail> {
  const target = await accountByNickname(db, nickname);
  return target ? blockAccount(db, me, target.id) : { error: "player_not_found", status: 404 };
}

export type BlockedPerson = FriendPerson & { blockId: number };

export async function listBlocked(db: Db, me: string): Promise<BlockedPerson[]> {
  const rows = rowsOf(
    await db.execute(sql`
      SELECT b.id AS block_id, p.nickname, p.display_name, p.icon_id, p.accent, p.wins
      FROM rank_blocks b JOIN rank_players p ON p.id = b.blocked_id
      WHERE b.player_id = ${me} ORDER BY b.id DESC
    `),
  );
  return rows.map((r) => ({
    blockId: Number(r.block_id),
    nickname: String(r.nickname ?? ""),
    displayName: String(r.display_name || r.nickname || ""),
    iconId: String(r.icon_id ?? "spade"),
    accent: String(r.accent ?? "indigo"),
    rank: rankFromWins(Number(r.wins) || 0),
  }));
}

/** Pelo número do bloqueio: quem foi bloqueado pode ter trocado de nome ou nem ter @usuário. */
export async function unblock(db: Db, me: string, blockId: number): Promise<{ ok: true }> {
  await db.execute(sql`DELETE FROM rank_blocks WHERE id = ${blockId} AND player_id = ${me}`);
  return { ok: true };
}

/** Quem bloqueou quem entre as contas de uma mesa: conta → contas que ela bloqueou. */
export async function blocksAmong(db: Db, ids: string[]): Promise<Map<string, Set<string>>> {
  const blocks = new Map<string, Set<string>>();
  if (ids.length < 2) return blocks;
  const list = sql.join(ids.map((id) => sql`${id}`), sql`, `);
  const rows = rowsOf(
    await db.execute(sql`SELECT player_id, blocked_id FROM rank_blocks WHERE player_id IN (${list}) AND blocked_id IN (${list})`),
  );
  for (const row of rows) {
    const from = String(row.player_id);
    blocks.set(from, (blocks.get(from) ?? new Set()).add(String(row.blocked_id)));
  }
  return blocks;
}

/** O que a mesa online precisa: gravar a denúncia, bloquear e saber quem está bloqueado. */
export interface ModerationStore {
  report(report: NewReport): Promise<void>;
  block(me: string, blockedId: string): Promise<void>;
  blocksAmong(ids: string[]): Promise<Map<string, Set<string>>>;
}

/** Sem banco (rede local), nada é gravado: o bloqueio continua valendo no aparelho. */
export function createModerationStore(resolveDb: () => Promise<Db | null>): ModerationStore {
  return {
    async report(report) {
      const db = await resolveDb();
      if (!db) throw new Error("Database unavailable");
      await saveReport(db, report);
    },
    async block(me, blockedId) {
      const db = await resolveDb();
      if (db) await blockAccount(db, me, blockedId);
    },
    async blocksAmong(ids) {
      const db = ids.length > 1 ? await resolveDb() : null;
      return db ? blocksAmong(db, ids) : new Map();
    },
  };
}

// --- Painel ------------------------------------------------------------------

export type ReportedTarget = {
  kind: ReportKind;
  targetKey: string;
  /** Nome no momento da denúncia mais recente */
  reportedName: string;
  /** Nome de agora; null se a conta ou o clube não existe mais, e nos convidados */
  currentName: string | null;
  nickname: string | null;
  suspended: boolean;
  count: number;
  reasons: Partial<Record<ReportReason, number>>;
  lastAt: string | null;
};

/** Denúncias abertas juntas por alvo, das mais numerosas às menos. */
export async function openReports(db: Db): Promise<ReportedTarget[]> {
  const rows = rowsOf(
    await db.execute(sql`
      SELECT r.kind, r.target_key, r.target_name, r.reason, r.created_at AT TIME ZONE 'UTC' AS created_at,
        p.nickname, p.display_name, p.id AS account_id, (p.suspended_at IS NOT NULL) AS suspended, c.name AS club_name
      FROM rank_reports r
      LEFT JOIN rank_players p ON r.kind = 'account' AND p.id = r.target_key
      LEFT JOIN rank_clubs c ON r.kind = 'club' AND c.id::text = r.target_key
      WHERE r.resolved_at IS NULL
      ORDER BY r.created_at DESC
      LIMIT 500
    `),
  );
  const targets = new Map<string, ReportedTarget>();
  for (const row of rows) {
    const kind = String(row.kind) as ReportKind;
    const key = `${kind}:${String(row.target_key)}`;
    let target = targets.get(key);
    if (!target) {
      const account = row.account_id ? String(row.display_name || row.nickname || "") : null;
      const at = row.created_at instanceof Date ? row.created_at : new Date(String(row.created_at));
      target = {
        kind,
        targetKey: String(row.target_key),
        reportedName: String(row.target_name),
        currentName: kind === "club" ? (row.club_name ? String(row.club_name) : null) : account,
        nickname: row.nickname ? String(row.nickname) : null,
        suspended: row.suspended === true || row.suspended === "t",
        count: 0,
        reasons: {},
        lastAt: Number.isNaN(at.getTime()) ? null : at.toISOString(),
      };
      targets.set(key, target);
    }
    const reason = isReportReason(row.reason) ? row.reason : "other";
    target.count += 1;
    target.reasons[reason] = (target.reasons[reason] ?? 0) + 1;
  }
  return Array.from(targets.values()).sort((a, b) => b.count - a.count);
}

export async function countOpenReports(db: Db): Promise<number> {
  const [row] = rowsOf(
    await db.execute(sql`SELECT COUNT(DISTINCT (kind, target_key)) AS n FROM rank_reports WHERE resolved_at IS NULL`),
  );
  return Number(row?.n) || 0;
}

export const MODERATION_ACTIONS = ["dismiss", "reset_name", "suspend", "unsuspend"] as const;
export type ModerationAction = (typeof MODERATION_ACTIONS)[number];

/**
 * Decisão do administrador sobre um alvo. Todas encerram as denúncias abertas dele, menos reativar a conta.
 * Suspender derruba a sessão, tira do clube e do ranking; a pessoa ainda pode excluir a conta com e-mail e senha.
 */
export async function moderate(
  db: Db,
  input: { action: ModerationAction; kind: ReportKind; targetKey: string },
  isProtected: (account: { id: string; email: string | null }) => boolean,
  now = new Date(),
): Promise<{ ok: true } | Fail> {
  const { action, kind, targetKey } = input;
  if (action !== "dismiss") {
    if (kind === "guest") return { error: "guest_has_no_account", status: 400 };
    if (kind === "club") {
      if (action !== "reset_name") return { error: "invalid_input", status: 400 };
      await db.execute(sql`UPDATE rank_clubs SET name = ${"Clube "} || code WHERE id::text = ${targetKey}`);
    } else {
      const [account] = rowsOf(await db.execute(sql`SELECT id, email FROM rank_players WHERE id = ${targetKey}`));
      if (!account) return { error: "player_not_found", status: 404 };
      if (isProtected({ id: String(account.id), email: account.email ? String(account.email) : null })) {
        return { error: "admin_account", status: 409 };
      }
      await moderateAccount(db, targetKey, action, now);
    }
  }
  if (action !== "unsuspend") {
    await db.execute(sql`
      UPDATE rank_reports SET resolved_at = ${now.toISOString()}
      WHERE kind = ${kind} AND target_key = ${targetKey} AND resolved_at IS NULL
    `);
  }
  return { ok: true };
}

async function moderateAccount(db: Db, id: string, action: ModerationAction, now: Date): Promise<void> {
  if (action === "unsuspend") {
    await db.execute(sql`UPDATE rank_players SET suspended_at = NULL WHERE id = ${id}`);
    return;
  }
  // Os rankings do dia e da semana guardam o nome de cada partida. A tabela só existe depois da primeira
  const [table] = rowsOf(await db.execute(sql`SELECT to_regclass('match_results') IS NOT NULL AS ok`));
  if (table?.ok) await db.execute(sql`UPDATE match_results SET display_name = '—' WHERE rank_player_id = ${id}`);
  if (action === "suspend") {
    await db.execute(sql`UPDATE rank_players SET suspended_at = ${now.toISOString()}, auth_token_hash = NULL WHERE id = ${id}`);
    await db.execute(sql`DELETE FROM rank_sessions WHERE player_id = ${id}`);
    await db.execute(sql`DELETE FROM rank_presence WHERE player_id = ${id}`);
    await leaveClub(db, id);
    return;
  }
  // Sem os dois nomes, a pessoa escolhe outros; até lá fica fora do ranking
  await db.execute(sql`UPDATE rank_players SET display_name = '', nickname = NULL WHERE id = ${id}`);
}
