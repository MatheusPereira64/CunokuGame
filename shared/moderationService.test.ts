import { beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { sql } from "drizzle-orm";
import { createClub, myClub } from "./clubsService";
import { addFriend, listFriends } from "./friendsService";
import {
  blockByNickname,
  blocksAmong,
  countOpenReports,
  listBlocked,
  MAX_REPORTS_PER_DAY,
  moderate,
  openReports,
  purgeOldReports,
  reportAccount,
  reportClub,
  saveReport,
  unblock,
} from "./moderationService";
import { handleModerationApi } from "./moderationApi";
import { getLeaderboard, getPlayerByToken, getPublicProfile, loginRankPlayer, registerRankPlayer, updateRankProfile } from "./rankService";
import { RANK_SCHEMA_STATEMENTS } from "./schemaSql";

async function freshDb() {
  const db = drizzle(new PGlite());
  for (const statement of RANK_SCHEMA_STATEMENTS) await db.execute(statement);
  for (const [id, nick] of [["a", "ana"], ["b", "bia"], ["c", "caio"]] as const) {
    await db.execute(sql`INSERT INTO rank_players (id, nickname, display_name, wins) VALUES (${id}, ${nick}, ${nick.toUpperCase()}, 3)`);
  }
  return db;
}

const nobody = () => false;
let db: Awaited<ReturnType<typeof freshDb>>;
beforeEach(async () => {
  db = await freshDb();
});

describe("denúncias", () => {
  it("junta as denúncias por alvo, e a mesma pessoa conta uma vez", async () => {
    expect(await reportAccount(db, "a", "@bia", "name")).toEqual({ ok: true });
    await reportAccount(db, "a", "bia", "behavior");
    await reportAccount(db, "c", "bia", "behavior");
    expect(await openReports(db)).toMatchObject([
      { kind: "account", targetKey: "b", currentName: "BIA", nickname: "bia", count: 2, reasons: { name: 1, behavior: 1 }, suspended: false },
    ]);
    expect(await countOpenReports(db)).toBe(1);
  });

  it("recusa denunciar a si mesmo ou quem não existe, e limita por dia", async () => {
    expect(await reportAccount(db, "a", "ana", "name")).toMatchObject({ error: "report_self" });
    expect(await reportAccount(db, "a", "ninguem", "name")).toMatchObject({ error: "player_not_found" });
    for (let i = 0; i < MAX_REPORTS_PER_DAY; i++) {
      await saveReport(db, { kind: "guest", targetKey: `r:${i}`, targetName: "X", reporterKey: "a", reason: "name" });
    }
    expect(await reportAccount(db, "a", "bia", "name")).toMatchObject({ error: "report_limit" });
  });

  it("denuncia clube, troca o nome dele e encerra a denúncia", async () => {
    await createClub(db, "b", "Reis do Baralho");
    expect(await reportClub(db, "a", "reis do baralho")).toEqual({ ok: true });
    const [target] = await openReports(db);
    expect(target).toMatchObject({ kind: "club", currentName: "Reis do Baralho" });
    await moderate(db, { action: "reset_name", kind: "club", targetKey: target!.targetKey }, nobody);
    expect((await myClub(db, "b", [])).club?.name).toMatch(/^Clube [A-Z0-9]{6}$/);
    expect(await openReports(db)).toEqual([]);
  });

  it("apaga as denúncias antigas", async () => {
    await reportAccount(db, "a", "bia", "name");
    await db.execute(sql`UPDATE rank_reports SET created_at = NOW() - INTERVAL '91 days'`);
    await reportAccount(db, "c", "bia", "name");
    await purgeOldReports(db);
    expect((await openReports(db))[0]?.count).toBe(1);
  });
});

describe("bloqueios", () => {
  it("desfaz a amizade, impede novo pedido dos dois lados e some da lista ao desbloquear", async () => {
    await addFriend(db, "a", "bia");
    await addFriend(db, "b", "ana");
    expect((await listFriends(db, "a")).friends).toHaveLength(1);
    await blockByNickname(db, "a", "bia");
    expect(await listFriends(db, "a")).toMatchObject({ friends: [], incoming: [], outgoing: [] });
    expect(await addFriend(db, "a", "bia")).toMatchObject({ error: "friend_blocked" });
    // Quem foi bloqueado não descobre
    expect(await addFriend(db, "b", "ana")).toMatchObject({ error: "friend_not_found" });
    expect(await blocksAmong(db, ["a", "b", "c"])).toEqual(new Map([["a", new Set(["b"])]]));

    const [blocked] = await listBlocked(db, "a");
    expect(blocked).toMatchObject({ nickname: "bia" });
    // Outra conta não consegue desfazer o bloqueio
    await unblock(db, "c", blocked!.blockId);
    expect(await listBlocked(db, "a")).toHaveLength(1);
    await unblock(db, "a", blocked!.blockId);
    expect(await addFriend(db, "b", "ana")).toEqual({ status: "requested" });
  });
});

describe("punições", () => {
  it("suspender derruba a sessão, impede entrar e tira do ranking; reativar desfaz", async () => {
    const created = await registerRankPlayer(db, { email: "x@example.com", password: "senha-de-teste", displayName: "Xis" });
    if ("error" in created) throw new Error(created.error);
    const id = created.profile.playerId;
    await updateRankProfile(db, created.token, { nickname: "xis" });
    await moderate(db, { action: "suspend", kind: "account", targetKey: id }, nobody);
    expect(await getPlayerByToken(db, created.token)).toBeNull();
    expect(await loginRankPlayer(db, { email: "x@example.com", password: "senha-de-teste" })).toMatchObject({ error: "account_suspended", status: 403 });
    expect(await loginRankPlayer(db, { email: "x@example.com", password: "errada-errada" })).toMatchObject({ error: "invalid_credentials" });
    expect((await getLeaderboard(db)).map((e) => e.nickname)).not.toContain("xis");
    expect(await getPublicProfile(db, "xis")).toBeNull();
    await moderate(db, { action: "unsuspend", kind: "account", targetKey: id }, nobody);
    expect(await loginRankPlayer(db, { email: "x@example.com", password: "senha-de-teste" })).toHaveProperty("token");
  });

  it("apagar o nome tira do ranking e administrador fica protegido", async () => {
    await moderate(db, { action: "reset_name", kind: "account", targetKey: "b" }, nobody);
    expect((await getLeaderboard(db)).map((e) => e.nickname)).toEqual(["ana", "caio"]);
    expect(await moderate(db, { action: "suspend", kind: "account", targetKey: "a" }, (p) => p.id === "a")).toMatchObject({ error: "admin_account" });
    expect(await moderate(db, { action: "suspend", kind: "guest", targetKey: "ABCD:1" }, nobody)).toMatchObject({ error: "guest_has_no_account" });
  });

  it("nome ofensivo não entra no perfil nem no cadastro", async () => {
    const created = await registerRankPlayer(db, { email: "y@example.com", password: "senha-de-teste", displayName: "caralho" });
    if ("error" in created) throw new Error(created.error);
    expect(created.profile.displayName).toBe("");
    expect(await updateRankProfile(db, created.token, { nickname: "puta" })).toMatchObject({ error: "name_not_allowed" });
    expect(await updateRankProfile(db, created.token, { displayName: "Hitler" })).toMatchObject({ error: "name_not_allowed" });
    expect(await createClub(db, "a", "Filhos da Puta")).toMatchObject({ error: "name_not_allowed" });
  });
});

describe("rotas", () => {
  const access = { ids: new Set<string>(), emails: new Set(["adm@example.com"]) };
  const call = (token: string | null, method: string, path: string, body?: unknown) =>
    handleModerationApi({ db, method, path: `/api/rank/moderation/${path}`, token, readBody: async () => body, access });

  it("exige conta para denunciar e administrador para ver e decidir", async () => {
    const user = await registerRankPlayer(db, { email: "u@example.com", password: "senha-de-teste" });
    const adm = await registerRankPlayer(db, { email: "adm@example.com", password: "senha-de-teste" });
    if ("error" in user || "error" in adm) throw new Error("cadastro");
    expect(await call(null, "POST", "report", { nickname: "bia" })).toMatchObject({ status: 401 });
    expect(await call(user.token, "POST", "report", { nickname: "bia", reason: "cheating" })).toMatchObject({ status: 200 });
    expect(await call(user.token, "POST", "report", {})).toMatchObject({ status: 400 });
    expect(await call(user.token, "GET", "reports")).toMatchObject({ status: 403 });
    const decision = { action: "suspend", kind: "account", targetKey: "b" };
    expect(await call(user.token, "POST", "decide", decision)).toMatchObject({ status: 403 });
    expect(await call(adm.token, "GET", "reports")).toMatchObject({ status: 200, body: { targets: [{ targetKey: "b" }] } });
    expect(await call(adm.token, "POST", "decide", decision)).toMatchObject({ status: 200 });
    expect(await call(adm.token, "GET", "reports")).toMatchObject({ body: { targets: [] } });
    expect(await call(user.token, "GET", "outra")).toBeNull();
  });
});
