import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { sql } from "drizzle-orm";
import { purgeOldRooms } from "./roomRetention";
import { CREATE_ROOMS_TABLE } from "./schemaSql";

const NOW = new Date("2026-12-20T12:00:00Z");

async function dbWithRooms(withLeague = true) {
  const db = drizzle(new PGlite());
  await db.execute(CREATE_ROOMS_TABLE);
  const add = (code: string, created: string) =>
    db.execute(sql`INSERT INTO rooms (code, host_id, created_at, game_state) VALUES (${code}, 'h', ${created}, '{"players":[{"name":"Ana"}]}'::jsonb)`);
  await add("OLDA", "2026-11-19T12:00:00Z");
  await add("LIGA", "2026-11-01T12:00:00Z");
  await add("DIAA", "2026-11-01T12:00:00Z");
  await add("NOVA", "2026-11-21T12:00:00Z");
  if (withLeague) {
    await db.execute(sql`CREATE TABLE match_results (room_code TEXT, points INTEGER)`);
    await db.execute(sql`CREATE TABLE daily_entries (room_code TEXT)`);
    await db.execute(sql`INSERT INTO match_results VALUES ('LIGA', 3)`);
    await db.execute(sql`INSERT INTO daily_entries VALUES ('DIAA')`);
  }
  return db;
}

async function remaining(db: Awaited<ReturnType<typeof dbWithRooms>>) {
  const { rows } = await db.execute(sql`SELECT code, game_state IS NOT NULL AS kept FROM rooms ORDER BY code`);
  return Object.fromEntries(rows.map((r) => [r.code, r.kept]));
}

describe("mesas online antigas", () => {
  it("apaga as vencidas, guarda as recentes e mantém o código das que têm resultado", async () => {
    const db = await dbWithRooms();
    expect(await purgeOldRooms(db, { now: NOW })).toBe(3);
    expect(await remaining(db)).toEqual({ DIAA: false, LIGA: false, NOVA: true });
    expect((await db.execute(sql`SELECT points FROM match_results`)).rows).toEqual([{ points: 3 }]);
    // Nada sobra para a próxima rodada: as salas já esvaziadas não voltam para a lista
    expect(await purgeOldRooms(db, { now: NOW })).toBe(0);
  });

  it("sala que não pôde ser apagada (alguém conectado) fica para outro dia", async () => {
    const db = await dbWithRooms();
    const forget = async (codes: string[]) => codes.filter((code) => code !== "OLDA");
    expect(await purgeOldRooms(db, { now: NOW, forget })).toBe(2);
    expect(await remaining(db)).toEqual({ DIAA: false, LIGA: false, NOVA: true, OLDA: true });
  });

  it("funciona em banco sem as tabelas da liga, e em banco vazio", async () => {
    const db = await dbWithRooms(false);
    expect(await purgeOldRooms(db, { now: NOW })).toBe(3);
    expect(await remaining(db)).toEqual({ NOVA: true });
    expect(await purgeOldRooms(drizzle(new PGlite()), { now: NOW })).toBe(0);
  });
});
