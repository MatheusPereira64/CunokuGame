import { beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { sql } from "drizzle-orm";
import { RANK_SCHEMA_STATEMENTS } from "./schemaSql";
import type { ScoredResult } from "./competition";
import {
  clubsWeekStandings,
  createClub,
  joinClub,
  kickMember,
  leaveClub,
  MAX_CLUB_MEMBERS,
  myClub,
  newClubCode,
  normalizeClubName,
} from "./clubsService";

// Postgres de verdade, em memória: o SQL dos clubes roda como no Neon
async function freshDb() {
  const db = drizzle(new PGlite());
  for (const statement of RANK_SCHEMA_STATEMENTS) await db.execute(statement);
  for (const [id, nick] of [["a", "ana"], ["b", "bia"], ["c", "caio"], ["d", "duda"]] as const) {
    await db.execute(sql`INSERT INTO rank_players (id, nickname, display_name) VALUES (${id}, ${nick}, ${nick.toUpperCase()})`);
  }
  return db;
}

const result = (id: string, points: number, won = true): ScoredResult =>
  ({ rankPlayerId: id, displayName: id.toUpperCase(), points, won, score: 0, createdAt: new Date("2026-12-01T10:00:00Z") }) as ScoredResult;

async function codeOf(db: Awaited<ReturnType<typeof freshDb>>, me: string): Promise<string> {
  const view = await myClub(db, me, []);
  if (!view.club) throw new Error("sem clube");
  return view.club.code;
}

describe("nomes e códigos de clube", () => {
  it("aceita letras de qualquer idioma e limpa espaços; recusa símbolos e tamanhos fora do limite", () => {
    expect(normalizeClubName("  Os   Reis  do Baralho ")).toBe("Os Reis do Baralho");
    expect(normalizeClubName("Ação 九")).toBe("Ação 九");
    expect(normalizeClubName("ab")).toBeNull();
    expect(normalizeClubName("x".repeat(25))).toBeNull();
    expect(normalizeClubName("<script>")).toBeNull();
  });

  it("código de 6 letras sem as que se confundem (0, O, 1, I)", () => {
    const code = newClubCode();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  });
});

describe("clubes", () => {
  let db: Awaited<ReturnType<typeof freshDb>>;
  beforeEach(async () => {
    db = await freshDb();
  });

  it("cria, entra pelo código e soma os pontos da semana", async () => {
    expect(await createClub(db, "a", "Reis do Baralho")).toMatchObject({ code: expect.any(String) });
    const code = await codeOf(db, "a");
    expect(await joinClub(db, "b", code.toLowerCase())).toEqual({ ok: true });

    const week = [result("a", 30), result("b", 50), result("c", 99)];
    const { club } = await myClub(db, "b", week);
    expect(club).toMatchObject({ name: "Reis do Baralho", isOwner: false, weekPoints: 80, weekRank: 1 });
    expect(club!.members.map((m) => [m.nickname, m.points, m.owner, m.me])).toEqual([
      ["bia", 50, false, true],
      ["ana", 30, true, false],
    ]);
  });

  it("um clube por conta, nome único e código errado", async () => {
    await createClub(db, "a", "Reis");
    expect(await createClub(db, "a", "Outro")).toMatchObject({ error: "club_already_member" });
    expect(await createClub(db, "b", "reis")).toMatchObject({ error: "club_name_taken" });
    expect(await joinClub(db, "b", "ZZZZZZ")).toMatchObject({ error: "club_not_found" });
    expect(await joinClub(db, "a", await codeOf(db, "a"))).toMatchObject({ error: "club_already_member" });
  });

  it("clube cheio não aceita mais ninguém", async () => {
    await createClub(db, "a", "Lotado");
    const code = await codeOf(db, "a");
    for (let i = 1; i < MAX_CLUB_MEMBERS; i++) {
      await db.execute(sql`INSERT INTO rank_club_members (player_id, club_id) SELECT ${`x${i}`}, club_id FROM rank_club_members WHERE player_id = 'a'`);
    }
    expect(await joinClub(db, "b", code)).toMatchObject({ error: "club_full" });
  });

  it("dono que sai passa o clube ao mais antigo; o último a sair apaga o clube", async () => {
    await createClub(db, "a", "Passa");
    const code = await codeOf(db, "a");
    await joinClub(db, "b", code);
    await joinClub(db, "c", code);
    await leaveClub(db, "a");
    expect((await myClub(db, "b", [])).club?.isOwner).toBe(true);
    expect((await myClub(db, "a", [])).club).toBeNull();
    await leaveClub(db, "b");
    await leaveClub(db, "c");
    // Nome livre de novo
    expect(await createClub(db, "d", "Passa")).toMatchObject({ code: expect.any(String) });
  });

  it("só o dono tira membros", async () => {
    await createClub(db, "a", "Regras");
    const code = await codeOf(db, "a");
    await joinClub(db, "b", code);
    await joinClub(db, "c", code);
    expect(await kickMember(db, "b", "caio")).toMatchObject({ error: "club_not_owner" });
    expect(await kickMember(db, "a", "@caio")).toEqual({ ok: true });
    expect((await myClub(db, "c", [])).club).toBeNull();
    expect(await kickMember(db, "a", "ana")).toMatchObject({ error: "club_member_not_found" });
  });

  it("ranking de clubes da semana marca o seu e ignora quem não pontuou", async () => {
    await createClub(db, "a", "Alfa");
    await createClub(db, "c", "Gama");
    await createClub(db, "d", "Zero");
    await joinClub(db, "b", await codeOf(db, "a"));
    const rows = await clubsWeekStandings(db, "c", [result("a", 10), result("b", 10), result("c", 40)]);
    expect(rows).toEqual([
      { rank: 1, name: "Gama", members: 1, points: 40, mine: true },
      { rank: 2, name: "Alfa", members: 2, points: 20, mine: false },
    ]);
  });
});
