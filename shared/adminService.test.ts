import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { sql } from "drizzle-orm";
import { CREATE_ROOMS_TABLE, RANK_SCHEMA_STATEMENTS } from "./schemaSql";
import { getPlayerByToken, registerRankPlayer } from "./rankService";
import { activeRooms, adminAccounts, adminOverview, parseAdminEmails, parseAdminIds, toAdminRoom } from "./adminService";
import { handleAdminApi } from "./adminApi";

const NOW = new Date("2026-12-08T12:00:00Z");

// Postgres de verdade, em memória: o SQL do painel roda como no Neon
async function freshDb() {
  const db = drizzle(new PGlite());
  await db.execute(CREATE_ROOMS_TABLE);
  for (const statement of RANK_SCHEMA_STATEMENTS) await db.execute(statement);
  return db;
}

async function account(db: Awaited<ReturnType<typeof freshDb>>, email: string) {
  const result = await registerRankPlayer(db, { email, password: "senha-forte-123", displayName: email.split("@")[0] });
  if ("error" in result) throw new Error(result.error);
  const player = await getPlayerByToken(db, result.token);
  return { token: result.token, id: player!.id };
}

const state = (over: Record<string, unknown>) => ({
  players: [
    { id: "p1", name: "Ana", isBot: false },
    { id: "b1", name: "Bot", isBot: true },
  ],
  turnPhase: "draw",
  round: 3,
  winnerId: null,
  ...over,
});

describe("painel de administração", () => {
  it("lê a lista de admins da variável", () => {
    expect([...parseAdminIds(" a, b ,,c ")]).toEqual(["a", "b", "c"]);
    expect(parseAdminIds(undefined).size).toBe(0);
  });

  it("só a conta listada entra; as outras só descobrem o próprio ID", async () => {
    const db = await freshDb();
    const admin = await account(db, "dono@exemplo.com");
    const other = await account(db, "outro@exemplo.com");
    const call = (path: string, token: string | null) =>
      handleAdminApi({ db, method: "GET", path, token, access: { ids: new Set([admin.id]), emails: new Set() }, searchParams: new URLSearchParams(), now: NOW });

    expect((await call("/api/rank/admin/overview", null))?.status).toBe(401);
    expect((await call("/api/rank/admin/check", other.token))?.body).toEqual({ admin: false, playerId: other.id });
    expect((await call("/api/rank/admin/overview", other.token))?.status).toBe(403);
    expect((await call("/api/rank/admin/accounts", other.token))?.status).toBe(403);
    expect((await call("/api/rank/admin/check", admin.token))?.body).toEqual({ admin: true, playerId: admin.id });
    expect((await call("/api/rank/admin/overview", admin.token))?.status).toBe(200);
    expect(await call("/api/rank/friends", admin.token)).toBeNull();
    // Sem a variável, ninguém entra
    const noAdmins = await handleAdminApi({ db, method: "GET", path: "/api/rank/admin/rooms", token: admin.token, access: { ids: new Set(), emails: new Set() }, searchParams: new URLSearchParams() });
    expect(noAdmins?.status).toBe(403);
  });

  it("libera pelo e-mail da conta, sem diferenciar maiúsculas", async () => {
    const db = await freshDb();
    const dono = await account(db, "dono@exemplo.com");
    const outro = await account(db, "outro@exemplo.com");
    expect([...parseAdminEmails(" Dono@Exemplo.com , invalido ,")]).toEqual(["dono@exemplo.com"]);
    const access = { ids: new Set<string>(), emails: parseAdminEmails("DONO@exemplo.com") };
    const call = (token: string) =>
      handleAdminApi({ db, method: "GET", path: "/api/rank/admin/overview", token, access, searchParams: new URLSearchParams(), now: NOW });
    expect((await call(dono.token))?.status).toBe(200);
    expect((await call(outro.token))?.status).toBe(403);
  });

  it("conta contas, aparelhos, clubes e quem está online", async () => {
    const db = await freshDb();
    const a = await account(db, "ana@exemplo.com");
    await account(db, "bia@exemplo.com");
    await db.execute(sql`UPDATE rank_players SET created_at = ${"2026-11-01T00:00:00Z"} WHERE id = ${a.id}`);
    await db.execute(sql`INSERT INTO rank_presence (player_id, last_seen) VALUES (${a.id}, ${"2026-12-08T11:59:30Z"})`);
    await db.execute(sql`INSERT INTO rank_push_subs (id, player_id, kind, data) VALUES ('s1', ${a.id}, 'fcm', '{}')`);

    const overview = await adminOverview(db, NOW);
    expect(overview.accounts).toMatchObject({ total: 2, withEmail: 2, newThisWeek: 1, seenThisWeek: 1, onlineNow: 1 });
    expect(overview.pushDevices).toBe(1);
    expect(overview.clubs).toBe(0);
    expect(overview.metrics.days).toBe(30);
  });

  it("busca contas pelo nome, sem tratar % como curinga", async () => {
    const db = await freshDb();
    await account(db, "carla@exemplo.com");
    await account(db, "davi@exemplo.com");
    const found = await adminAccounts(db, { query: "CAR" });
    expect(found.map((x) => x.displayName)).toEqual(["carla"]);
    expect(found[0]).toMatchObject({ hasEmail: true, gamesPlayed: 0, lastSeen: null });
    expect(await adminAccounts(db, { query: "%" })).toEqual([]);
    expect(await adminAccounts(db, {})).toHaveLength(2);
  });

  it("mostra só salas recentes sem vencedor", async () => {
    const db = await freshDb();
    const insert = (code: string, created: string, gameState: unknown, mode = "multiplayer") =>
      db.execute(sql`INSERT INTO rooms (code, host_id, game_mode, created_at, game_state) VALUES (${code}, 'h', ${mode}, ${created}, ${JSON.stringify(gameState)}::jsonb)`);
    await insert("PLAY", "2026-12-08T11:00:00Z", state({}));
    await insert("WAIT", "2026-12-08T11:30:00Z", state({ turnPhase: "waiting" }));
    await insert("DONE", "2026-12-08T11:40:00Z", state({ winnerId: "p1" }));
    await insert("OLD1", "2026-12-07T10:00:00Z", state({}));
    await insert("DAY1", "2026-12-08T11:50:00Z", state({}), "daily");

    const rooms = await activeRooms(db, NOW);
    expect(rooms.map((r) => [r.code, r.status, r.round])).toEqual([
      ["WAIT", "waiting", null],
      ["PLAY", "playing", 3],
    ]);
    // A hora gravada em UTC volta igual, sem virar hora local
    expect(rooms[1]!.createdAt).toBe("2026-12-08T11:00:00.000Z");
    expect(rooms[1]!.players).toEqual([
      { name: "Ana", isBot: false },
      { name: "Bot", isBot: true },
    ]);
  });

  it("sala sem estado ainda conta como esperando", () => {
    expect(toAdminRoom({ code: "NEW1", status: "waiting", game_mode: "multiplayer", created_at: NOW, game_state: null })).toMatchObject({
      status: "waiting",
      players: [],
      createdAt: NOW.toISOString(),
    });
  });
});
