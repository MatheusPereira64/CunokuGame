import { sql } from "drizzle-orm";

/** Mesas online mais antigas que isto são apagadas. A política de privacidade cita o mesmo prazo. */
export const ROOM_RETENTION_DAYS = 30;
/** Por rodada: no Cloudflare cada sala apagada custa uma chamada. O que sobrar sai no dia seguinte. */
const MAX_PER_RUN = 400;
const DAY_MS = 86_400_000;

/**
 * Apaga as mesas antigas. `forget` apaga a cópia que a sala guarda fora do banco e devolve só os códigos
 * que pôde apagar: sala com alguém conectado fica para outro dia.
 */
export async function purgeOldRooms(
  db: any,
  { now = new Date(), forget }: { now?: Date; forget?: (codes: string[]) => Promise<string[]> } = {},
): Promise<number> {
  const before = new Date(now.getTime() - ROOM_RETENTION_DAYS * DAY_MS).toISOString();
  const [tables] = rowsOf(
    await db.execute(sql`SELECT to_regclass('rooms') IS NOT NULL AS rooms, to_regclass('match_results') IS NOT NULL AS results, to_regclass('daily_entries') IS NOT NULL AS daily`),
  );
  if (!tables?.rooms) return 0;
  // Um resultado da liga vale uma vez por sala e conta: se o código voltasse a ser sorteado, a partida nova
  // não pontuaria. Essas salas perdem só a mesa (nomes e jogadas) e o código continua ocupado.
  const inResults = tables.results ? sql`EXISTS (SELECT 1 FROM match_results m WHERE m.room_code = r.code)` : sql`FALSE`;
  const inDaily = tables.daily ? sql`EXISTS (SELECT 1 FROM daily_entries d WHERE d.room_code = r.code)` : sql`FALSE`;
  const referenced = sql`(${inResults} OR ${inDaily})`;
  const old = rowsOf(
    await db.execute(sql`
      SELECT r.code FROM rooms r
      WHERE r.created_at < ${before} AND (r.game_state IS NOT NULL OR NOT ${referenced})
      ORDER BY r.created_at
      LIMIT ${MAX_PER_RUN}
    `),
  ).map((r) => String(r.code));
  const codes = forget && old.length > 0 ? await forget(old) : old;
  if (codes.length === 0) return 0;
  const list = sql.join(codes.map((code) => sql`${code}`), sql`, `);
  await db.execute(sql`UPDATE rooms r SET game_state = NULL WHERE r.code IN (${list}) AND ${referenced}`);
  await db.execute(sql`DELETE FROM rooms r WHERE r.code IN (${list}) AND NOT ${referenced}`);
  return codes.length;
}

function rowsOf(result: unknown): Record<string, unknown>[] {
  if (Array.isArray(result)) return result as Record<string, unknown>[];
  return ((result as { rows?: Record<string, unknown>[] })?.rows ?? []) as Record<string, unknown>[];
}
