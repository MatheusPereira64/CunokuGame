import { beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { sql } from "drizzle-orm";
import { RANK_SCHEMA_STATEMENTS } from "./schemaSql";
import {
  addFriend,
  friendsWeekStandings,
  inviteFriend,
  listFriends,
  mutualFriendIds,
  removeFriend,
  touchPresence,
} from "./friendsService";

// Postgres de verdade, em memória: o SQL dos amigos roda como no Neon
async function freshDb() {
  const db = drizzle(new PGlite());
  for (const statement of RANK_SCHEMA_STATEMENTS) await db.execute(statement);
  for (const [id, nick, wins] of [["a", "ana", 3], ["b", "bia", 30], ["c", "caio", 0]] as const) {
    await db.execute(sql`INSERT INTO rank_players (id, nickname, display_name, wins) VALUES (${id}, ${nick}, ${nick.toUpperCase()}, ${wins})`);
  }
  return db;
}

describe("amigos entre contas", () => {
  let db: Awaited<ReturnType<typeof freshDb>>;
  beforeEach(async () => {
    db = await freshDb();
  });

  it("adicionar é um pedido; vira amizade quando o outro adiciona de volta", async () => {
    expect(await addFriend(db, "a", "@bia")).toEqual({ status: "requested" });
    expect((await listFriends(db, "a")).outgoing.map((p) => p.nickname)).toEqual(["bia"]);
    expect((await listFriends(db, "b")).incoming.map((p) => p.nickname)).toEqual(["ana"]);

    expect(await addFriend(db, "b", "ana")).toEqual({ status: "friends" });
    const ana = await listFriends(db, "a");
    expect(ana.friends.map((f) => f.nickname)).toEqual(["bia"]);
    expect(ana.incoming).toEqual([]);
    expect(ana.outgoing).toEqual([]);
    expect(await mutualFriendIds(db, "a")).toEqual(["b"]);
  });

  it("recusa usuário inexistente e a própria conta", async () => {
    expect(await addFriend(db, "a", "ninguem")).toMatchObject({ status: 404 });
    expect(await addFriend(db, "a", "ana")).toMatchObject({ error: "friend_self" });
  });

  it("só amigos mútuos veem se você está online e em que sala", async () => {
    await addFriend(db, "a", "bia");
    const now = new Date("2026-12-01T12:00:00Z");
    await touchPresence(db, "b", "ABCD", now);
    // Pedido ainda não aceito: Bia aparece só como pendente, sem presença
    expect((await listFriends(db, "a", now)).outgoing[0]).not.toHaveProperty("online");

    await addFriend(db, "b", "ana");
    const [bia] = (await listFriends(db, "a", now)).friends;
    expect(bia).toMatchObject({ nickname: "bia", online: true, roomCode: "ABCD", rank: expect.any(String) });

    // Três minutos depois sem avisar: offline e sem sala
    const later = new Date(now.getTime() + 3 * 60_000);
    expect((await listFriends(db, "a", later)).friends[0]).toMatchObject({ online: false, roomCode: null });
  });

  it("convite só entre amigos, entregue uma vez", async () => {
    expect(await inviteFriend(db, "a", "bia", "ABCD")).toMatchObject({ error: "not_friends" });
    await addFriend(db, "a", "bia");
    await addFriend(db, "b", "ana");
    expect(await inviteFriend(db, "a", "bia", "ABCD")).toEqual({ ok: true });
    await inviteFriend(db, "a", "bia", "ABCD");

    const first = await touchPresence(db, "b", null);
    expect(first.invites).toEqual([{ from: expect.objectContaining({ nickname: "ana" }), roomCode: "ABCD" }]);
    expect((await touchPresence(db, "b", null)).invites).toEqual([]);
  });

  it("convite esquecido por mais de 10 minutos não aparece mais", async () => {
    await addFriend(db, "a", "bia");
    await addFriend(db, "b", "ana");
    const t0 = new Date("2026-12-01T12:00:00Z");
    await inviteFriend(db, "a", "bia", "ABCD", t0);
    expect((await touchPresence(db, "b", null, new Date(t0.getTime() + 11 * 60_000))).invites).toEqual([]);
  });

  it("remover desfaz a amizade nos dois sentidos", async () => {
    await addFriend(db, "a", "bia");
    await addFriend(db, "b", "ana");
    await removeFriend(db, "b", "ana");
    expect(await listFriends(db, "a")).toEqual({ friends: [], incoming: [], outgoing: [] });
  });

  it("ignora código de sala inválido na presença", async () => {
    await touchPresence(db, "a", "<script>");
    await addFriend(db, "a", "bia");
    await addFriend(db, "b", "ana");
    expect((await listFriends(db, "b")).friends[0]?.roomCode).toBeNull();
  });
});

describe("ranking da semana entre amigos", () => {
  it("soma só os pontos de você e dos amigos, e quem não jogou aparece com 0", () => {
    const at = new Date("2026-12-01T10:00:00Z");
    const rows = [
      { rankPlayerId: "a", displayName: "Ana", won: true, score: 3, points: 10, createdAt: at },
      { rankPlayerId: "b", displayName: "Bia", won: false, score: 20, points: 2, createdAt: at },
      { rankPlayerId: "x", displayName: "Estranho", won: true, score: 0, points: 99, createdAt: at },
    ];
    const table = friendsWeekStandings({ id: "a", name: "Ana" }, [{ id: "b", name: "Bia" }, { id: "c", name: "Caio" }], rows);
    expect(table.map((r) => [r.rank, r.name, r.points, r.me])).toEqual([
      [1, "Ana", 10, true],
      [2, "Bia", 2, false],
      [3, "Caio", 0, false],
    ]);
  });
});
