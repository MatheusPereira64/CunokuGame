import { beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { sql } from "drizzle-orm";
import { handleAccountApi } from "./accountApi";
import { deleteAccount, requestPasswordReset, resetPassword, RESET_MAX_ATTEMPTS, RESET_MAX_PER_DAY } from "./accountService";
import { mailConfigFromEnv, sendMail, type MailMessage } from "./mail";
import { getMe, loginRankPlayer, registerRankPlayer, updateRankProfile } from "./rankService";
import { hashToken } from "./rankCrypto";
import { api } from "./routes";
import { CREATE_ROOMS_TABLE, RANK_SCHEMA_STATEMENTS } from "./schemaSql";

const NOBODY = { ids: new Set<string>(), emails: new Set<string>() };
// Valores de teste, só existem neste banco em memória
const OLD = "senha-antiga-1";
const NEW = "senha-nova-22";

// Postgres de verdade, em memória: o SQL roda como no Neon
async function freshDb(withLeague = true) {
  const db = drizzle(new PGlite());
  if (withLeague) {
    await db.execute(CREATE_ROOMS_TABLE);
    await db.execute(sql`CREATE TABLE match_results (id SERIAL, rank_player_id TEXT, display_name TEXT, room_code TEXT)`);
    await db.execute(sql`CREATE TABLE daily_entries (day TEXT, rank_player_id TEXT, room_code TEXT, player_id TEXT)`);
  }
  for (const statement of RANK_SCHEMA_STATEMENTS) await db.execute(statement);
  return db;
}

type TestDb = Awaited<ReturnType<typeof freshDb>>;

async function newAccount(db: TestDb, name: string) {
  const created = await registerRankPlayer(db, { email: `${name}@teste.dev`, password: OLD, displayName: name });
  if ("error" in created) throw new Error(created.error);
  await updateRankProfile(db, created.token, { nickname: name });
  return { id: created.profile.playerId, token: created.token, email: `${name}@teste.dev` };
}

async function count(db: TestDb, query: ReturnType<typeof sql>): Promise<number> {
  return (await db.execute(query)).rows.length;
}

describe("excluir a conta", () => {
  let db: TestDb;
  let ana: Awaited<ReturnType<typeof newAccount>>;
  let bia: Awaited<ReturnType<typeof newAccount>>;
  beforeEach(async () => {
    db = await freshDb();
    ana = await newAccount(db, "ana");
    bia = await newAccount(db, "bia");
  });

  it("apaga a conta e tudo ligado a ela, sem tocar na conta dos outros", async () => {
    const { id } = ana;
    await db.execute(sql`INSERT INTO rank_friends (player_id, friend_id) VALUES (${id}, ${bia.id}), (${bia.id}, ${id})`);
    await db.execute(sql`INSERT INTO rank_presence (player_id, last_seen) VALUES (${id}, NOW()), (${bia.id}, NOW())`);
    await db.execute(sql`INSERT INTO rank_invites (from_id, to_id, room_code) VALUES (${id}, ${bia.id}, 'AAAA'), (${bia.id}, ${id}, 'BBBB')`);
    await db.execute(sql`INSERT INTO rank_push_subs (id, player_id, kind, data) VALUES ('s1', ${id}, 'web', '{}'::jsonb)`);
    await db.execute(sql`INSERT INTO match_results (rank_player_id, display_name, room_code) VALUES (${id}, 'ana', 'FIMM'), (${bia.id}, 'bia', 'FIMM'), (${id}, 'ana', 'JOGO')`);
    await db.execute(sql`INSERT INTO daily_entries (day, rank_player_id, room_code, player_id) VALUES ('2026-12-01', ${id}, 'DIAA', 'p')`);
    await db.execute(sql`
      INSERT INTO rooms (code, host_id, game_mode, game_state) VALUES
        ('FIMM', 'h', 'multiplayer', '{"winnerId":"x","players":[{"name":"ana"}]}'::jsonb),
        ('JOGO', 'h', 'multiplayer', '{"winnerId":null,"players":[{"name":"ana"}]}'::jsonb),
        ('DIAA', 'h', 'daily', '{"winnerId":null}'::jsonb),
        ('OUTR', 'h', 'multiplayer', '{"winnerId":"x"}'::jsonb)
    `);
    await requestPasswordReset(db, { email: ana.email, language: "pt" }, async () => undefined);
    await db.execute(sql`INSERT INTO rank_blocks (player_id, blocked_id) VALUES (${id}, ${bia.id}), (${bia.id}, ${id})`);
    await db.execute(sql`
      INSERT INTO rank_reports (kind, target_key, target_name, reporter_key, reason) VALUES
        ('account', ${id}, 'ana', ${bia.id}, 'name'), ('account', ${bia.id}, 'bia', ${id}, 'name')
    `);

    const forgotten: string[] = [];
    const result = await deleteAccount(db, ana.token, { password: OLD }, NOBODY, (codes) => void forgotten.push(...codes));
    expect(result).toEqual({ deleted: true, playerId: id });
    expect(forgotten.sort()).toEqual(["DIAA", "FIMM"]);

    // Nenhuma coluna de texto do banco guarda mais o ID da conta
    const columns = (await db.execute(sql`SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public' AND data_type = 'text'`)).rows as { table_name: string; column_name: string }[];
    expect(columns.length).toBeGreaterThan(20);
    for (const c of columns) {
      const left = await count(db, sql`SELECT 1 FROM ${sql.identifier(c.table_name)} WHERE ${sql.identifier(c.column_name)} = ${id}`);
      expect(left, `${c.table_name}.${c.column_name}`).toBe(0);
    }
    const cleared = (await db.execute(sql`SELECT code FROM rooms WHERE game_state IS NULL ORDER BY code`)).rows.map((r) => r.code);
    // A mesa em andamento continua: os outros ainda estão jogando
    expect(cleared).toEqual(["DIAA", "FIMM"]);

    expect(await getMe(db, ana.token)).toMatchObject({ status: 401 });
    expect(await loginRankPlayer(db, { email: ana.email, password: OLD })).toMatchObject({ error: "invalid_credentials" });
    expect(await getMe(db, bia.token)).toMatchObject({ profile: { nickname: "bia" } });
    expect(await count(db, sql`SELECT 1 FROM match_results`)).toBe(1);
  });

  it("pede a senha certa mesmo com a sessão aberta", async () => {
    expect(await deleteAccount(db, ana.token, {}, NOBODY)).toMatchObject({ error: "invalid_credentials" });
    expect(await deleteAccount(db, ana.token, { password: "errada-123" }, NOBODY)).toMatchObject({ error: "invalid_credentials" });
    // Conta com senha não aceita o atalho das contas antigas
    expect(await deleteAccount(db, ana.token, { nickname: "ana" }, NOBODY)).toMatchObject({ error: "invalid_credentials" });
    expect(await deleteAccount(db, null, { password: OLD }, NOBODY)).toMatchObject({ error: "unauthorized", status: 401 });
    expect(await count(db, sql`SELECT 1 FROM rank_players`)).toBe(2);
  });

  it("na web, sem sessão, bastam o e-mail e a senha", async () => {
    expect(await deleteAccount(db, null, { email: ana.email, password: "errada-123" }, NOBODY)).toMatchObject({ error: "invalid_credentials" });
    expect(await deleteAccount(db, null, { email: "ninguem@teste.dev", password: OLD }, NOBODY)).toMatchObject({ error: "invalid_credentials" });
    expect(await deleteAccount(db, null, { email: " ANA@teste.dev ", password: OLD }, NOBODY)).toMatchObject({ deleted: true });
  });

  it("conta antiga, sem senha, confirma com o nome de usuário", async () => {
    await db.execute(sql`INSERT INTO rank_players (id, nickname, auth_token_hash) VALUES ('velha', 'caio', ${await hashToken("tok")})`);
    expect(await deleteAccount(db, "tok", { nickname: "bia" }, NOBODY)).toMatchObject({ error: "invalid_credentials" });
    expect(await deleteAccount(db, "tok", {}, NOBODY)).toMatchObject({ error: "invalid_credentials" });
    expect(await deleteAccount(db, "tok", { nickname: "@Caio" }, NOBODY)).toEqual({ deleted: true, playerId: "velha" });
  });

  it("o clube passa para outro membro; sem ninguém, some", async () => {
    await db.execute(sql`INSERT INTO rank_clubs (id, code, name, owner_id) VALUES (1, 'ABCDEF', 'Os Lobos', ${ana.id})`);
    await db.execute(sql`INSERT INTO rank_club_members (player_id, club_id) VALUES (${ana.id}, 1), (${bia.id}, 1)`);
    await deleteAccount(db, ana.token, { password: OLD }, NOBODY);
    expect((await db.execute(sql`SELECT owner_id FROM rank_clubs`)).rows).toEqual([{ owner_id: bia.id }]);
    await deleteAccount(db, bia.token, { password: OLD }, NOBODY);
    expect(await count(db, sql`SELECT 1 FROM rank_clubs`)).toBe(0);
  });

  it("não exclui conta de administrador, para o e-mail dela não ficar livre", async () => {
    const admins = { ids: new Set<string>(), emails: new Set([ana.email]) };
    expect(await deleteAccount(db, ana.token, { password: OLD }, admins)).toMatchObject({ error: "admin_account", status: 409 });
    expect(await getMe(db, ana.token)).toHaveProperty("profile");
  });

  it("funciona em banco novo, sem as tabelas da liga e das salas", async () => {
    const fresh = await freshDb(false);
    const caio = await newAccount(fresh, "caio");
    expect(await deleteAccount(fresh, caio.token, { password: OLD }, NOBODY)).toMatchObject({ deleted: true });
  });
});

describe("recuperar a senha", () => {
  let db: TestDb;
  let ana: Awaited<ReturnType<typeof newAccount>>;
  let inbox: MailMessage[];
  const t0 = new Date("2026-12-20T12:00:00Z");
  const later = (minutes: number) => new Date(t0.getTime() + minutes * 60_000);
  const send = async (message: MailMessage) => void inbox.push(message);
  const lastCode = () => /\b\d{6}\b/.exec(inbox.at(-1)!.text)![0];
  const wrongCode = () => (lastCode() === "000000" ? "111111" : "000000");
  const ask = (now: Date, email = ana.email) => requestPasswordReset(db, { email, language: "pt" }, send, now);

  beforeEach(async () => {
    db = await freshDb();
    ana = await newAccount(db, "ana");
    inbox = [];
  });

  it("o código do e-mail troca a senha, entra aqui e sai dos outros aparelhos", async () => {
    expect(await ask(t0)).toBe("sent");
    expect(inbox[0]).toMatchObject({ to: ana.email });
    const result = await resetPassword(db, { email: ana.email, code: lastCode(), password: NEW }, later(5));
    expect(result).toMatchObject({ profile: { nickname: "ana" } });
    expect(await getMe(db, (result as { token: string }).token)).toHaveProperty("profile");
    expect(await getMe(db, ana.token)).toMatchObject({ status: 401 });
    expect(await loginRankPlayer(db, { email: ana.email, password: OLD })).toMatchObject({ error: "invalid_credentials" });
    expect(await loginRankPlayer(db, { email: ana.email, password: NEW })).toHaveProperty("token");
    // Só uma vez
    expect(await resetPassword(db, { email: ana.email, code: lastCode(), password: OLD }, later(6))).toMatchObject({ error: "invalid_code" });
  });

  it("o código não fica escrito no banco", async () => {
    await ask(t0);
    const rows = JSON.stringify((await db.execute(sql`SELECT * FROM rank_password_resets`)).rows);
    expect(rows).not.toContain(`"${lastCode()}"`);
  });

  it("o código vence em 15 minutos e o novo invalida o anterior", async () => {
    await ask(t0);
    expect(await resetPassword(db, { email: ana.email, code: lastCode(), password: NEW }, later(15))).toMatchObject({ error: "invalid_code" });
    await ask(later(20));
    const old = lastCode();
    await ask(later(22));
    if (old !== lastCode()) expect(await resetPassword(db, { email: ana.email, code: old, password: NEW }, later(23))).toMatchObject({ error: "invalid_code" });
    expect(await resetPassword(db, { email: ana.email, code: lastCode(), password: NEW }, later(23))).toHaveProperty("token");
  });

  it("depois de cinco erros nem o código certo vale", async () => {
    await ask(t0);
    for (let i = 0; i < RESET_MAX_ATTEMPTS; i++) {
      expect(await resetPassword(db, { email: ana.email, code: wrongCode(), password: NEW }, later(1))).toMatchObject({ error: "invalid_code" });
    }
    expect(await resetPassword(db, { email: ana.email, code: lastCode(), password: NEW }, later(1))).toMatchObject({ error: "invalid_code" });
    expect(await loginRankPlayer(db, { email: ana.email, password: OLD })).toHaveProperty("token");
  });

  it("limita os envios: um por minuto e cinco por dia, mesmo depois de usar o código", async () => {
    expect(await ask(t0)).toBe("sent");
    expect(await ask(later(0.5))).toBe("throttled");
    await resetPassword(db, { email: ana.email, code: lastCode(), password: NEW }, later(1));
    for (let i = 1; i < RESET_MAX_PER_DAY; i++) expect(await ask(later(i * 10))).toBe("sent");
    expect(await ask(later(200))).toBe("throttled");
    expect(inbox).toHaveLength(RESET_MAX_PER_DAY);
    expect(await ask(later(25 * 60))).toBe("sent");
  });

  it("e-mail sem conta não recebe nada", async () => {
    expect(await ask(t0, "ninguem@teste.dev")).toBe("unknown");
    expect(await ask(t0, "nem é e-mail")).toBe("unknown");
    expect(inbox).toEqual([]);
  });

  it("recusa senha curta sem gastar tentativa", async () => {
    await ask(t0);
    expect(await resetPassword(db, { email: ana.email, code: lastCode(), password: "curta" }, later(1))).toMatchObject({ error: "invalid_password" });
    expect((await db.execute(sql`SELECT attempts FROM rank_password_resets`)).rows).toEqual([{ attempts: 0 }]);
  });
});

describe("rotas da conta", () => {
  const mail = { apiKey: "k", from: "jogo@teste.dev" };
  const call = (db: TestDb, path: string, body: unknown, extra: Partial<Parameters<typeof handleAccountApi>[0]> = {}) =>
    handleAccountApi({ db, method: "POST", path, token: null, readBody: async () => body, access: NOBODY, mail, background: () => undefined, ...extra });

  it("sem serviço de e-mail, a recuperação aparece desligada", async () => {
    const db = await freshDb();
    expect(await call(db, api.account.options.path, null, { method: "GET", mail: null })).toEqual({ status: 200, body: { passwordReset: false } });
    expect(await call(db, api.account.forgot.path, { email: "a@teste.dev" }, { mail: null })).toMatchObject({ status: 503 });
    expect(await call(db, api.account.options.path, null, { method: "GET" })).toEqual({ status: 200, body: { passwordReset: true } });
  });

  it("responde igual com e sem conta, antes de o e-mail sair", async () => {
    const db = await freshDb();
    const ana = await newAccount(db, "ana");
    const work: Promise<unknown>[] = [];
    const send = vi.fn(async () => undefined);
    const extra = { send, background: (w: Promise<unknown>) => void work.push(w) };
    const known = await call(db, api.account.forgot.path, { email: ana.email }, extra);
    const unknown = await call(db, api.account.forgot.path, { email: "ninguem@teste.dev" }, extra);
    expect(known).toEqual({ status: 202, body: { ok: true } });
    expect(unknown).toEqual(known);
    await Promise.all(work);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("exclui pela rota e recusa pedido malformado", async () => {
    const db = await freshDb();
    const ana = await newAccount(db, "ana");
    expect(await call(db, api.account.remove.path, { password: 5 })).toMatchObject({ status: 400 });
    expect(await call(db, api.account.remove.path, { password: OLD }, { token: ana.token })).toMatchObject({ status: 200, body: { deleted: true } });
    expect(await call(db, api.account.remove.path, {}, { method: "GET" })).toMatchObject({ status: 405 });
    expect(await call(db, "/api/rank/friends", {})).toBeNull();
  });
});

describe("envio de e-mail", () => {
  it("só liga com a chave e o endereço", () => {
    expect(mailConfigFromEnv({})).toBeNull();
    expect(mailConfigFromEnv({ BREVO_API_KEY: "k" })).toBeNull();
    expect(mailConfigFromEnv({ BREVO_API_KEY: " k ", MAIL_FROM: "a@b.co" })).toEqual({ apiKey: "k", from: "a@b.co" });
  });

  it("manda o texto para a API e avisa da falha sem citar quem recebe", async () => {
    const fetchOk = vi.fn(async () => new Response("{}", { status: 201 }));
    const message = { to: "ana@teste.dev", subject: "Oi", text: "123456" };
    await sendMail({ apiKey: "k", from: "jogo@teste.dev" }, message, fetchOk as unknown as typeof fetch);
    const [, init] = fetchOk.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({ to: [{ email: "ana@teste.dev" }], textContent: "123456" });
    const fetchFail = (async () => new Response("ana@teste.dev", { status: 401 })) as unknown as typeof fetch;
    await expect(sendMail({ apiKey: "k", from: "x@y.co" }, message, fetchFail)).rejects.toThrow("mail provider answered 401");
  });
});
