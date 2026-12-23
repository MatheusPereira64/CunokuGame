import { sql, type SQL } from "drizzle-orm";
import { isAdminAccount, type AdminAccess } from "./adminService";
import { leaveClub } from "./clubsService";
import type { MailMessage } from "./mail";
import { isValidPassword, normalizeEmail, normalizeNickname } from "./rank";
import { hashPin, hashToken, randomHex, verifyPin } from "./rankCrypto";
import { findAccountByEmail, getPlayerByToken, startAccountSession, type AuthResult } from "./rankService";
import { randomInt } from "./secureRandom";
import type { RankPlayer } from "./schema";

/** Exclusão da conta e recuperação da senha, iguais no servidor Node e no Worker. */

type Row = Record<string, unknown>;
type Fail = { error: string; status: number };

function rowsOf(result: unknown): Row[] {
  if (Array.isArray(result)) return result as Row[];
  return ((result as { rows?: Row[] })?.rows ?? []) as Row[];
}

/** Um código por conta; pedir outro substitui o anterior. */
export const PASSWORD_RESETS_TABLE_SQL: SQL = sql`
  CREATE TABLE IF NOT EXISTS rank_password_resets (
    player_id TEXT PRIMARY KEY,
    code_hash TEXT NOT NULL,
    code_salt TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    sent_at TIMESTAMPTZ NOT NULL,
    window_start TIMESTAMPTZ NOT NULL,
    sent_count INTEGER NOT NULL DEFAULT 1
  )
`;

// --- Excluir a conta ---------------------------------------------------------

export type DeleteAccountInput = {
  /** Sem sessão (página na web): e-mail e senha bastam */
  email?: string;
  password?: string;
  /** Conta antiga, sem senha: o dono confirma digitando o nome de usuário */
  nickname?: string;
};

/** Quem pede a exclusão prova que é o dono, mesmo já logado: um celular emprestado não basta. */
async function ownerOf(db: any, token: string | null, input: DeleteAccountInput): Promise<RankPlayer | Fail> {
  const wrong: Fail = { error: "invalid_credentials", status: 403 };
  if (input.email !== undefined) {
    const row = await findAccountByEmail(db, input.email);
    return row && (await passwordMatches(row, input.password)) ? row : wrong;
  }
  const row = token ? await getPlayerByToken(db, token) : null;
  if (!row) return { error: "unauthorized", status: 401 };
  if (row.passwordHash) return (await passwordMatches(row, input.password)) ? row : wrong;
  const typed = normalizeNickname((input.nickname ?? "").replace(/^@/, ""));
  return typed && typed === row.nickname ? row : wrong;
}

async function passwordMatches(row: RankPlayer, password: string | undefined): Promise<boolean> {
  if (!row.passwordHash || !row.passwordSalt || !password) return false;
  return verifyPin(password, row.passwordSalt, row.passwordHash);
}

/**
 * Apaga a conta e tudo que está ligado a ela, de uma vez só (ou nada).
 * Conta de administrador fica: com o e-mail livre, outra pessoa poderia se cadastrar com ele e abrir o painel.
 */
export async function deleteAccount(
  db: any,
  token: string | null,
  input: DeleteAccountInput,
  admins: AdminAccess,
  /** Salas encerradas que tiveram a mesa apagada: no Worker, a cópia delas no Durable Object também sai */
  onRoomsCleared?: (codes: string[]) => void,
): Promise<{ deleted: true; playerId: string } | Fail> {
  const owner = await ownerOf(db, token, input);
  if ("error" in owner) return owner;
  if (isAdminAccount(admins, owner)) return { error: "admin_account", status: 409 };
  const rooms: string[] = await db.transaction((tx: any) => eraseAccount(tx, owner.id));
  if (rooms.length > 0) onRoomsCleared?.(rooms);
  return { deleted: true, playerId: owner.id };
}

async function eraseAccount(tx: any, id: string): Promise<string[]> {
  // O clube passa para o membro mais antigo, ou some se não sobrar ninguém
  await leaveClub(tx, id);
  // Criadas só no primeiro desafio diário ou partida online: num banco novo podem não existir
  const [tables] = rowsOf(
    await tx.execute(sql`SELECT to_regclass('rooms') IS NOT NULL AS rooms, to_regclass('match_results') IS NOT NULL AS results, to_regclass('daily_entries') IS NOT NULL AS daily`),
  );
  const rooms = [
    ...(tables?.rooms && tables.results ? await clearRooms(tx, id, "match_results") : []),
    ...(tables?.rooms && tables.daily ? await clearRooms(tx, id, "daily_entries") : []),
  ];
  if (tables?.results) await tx.execute(sql`DELETE FROM match_results WHERE rank_player_id = ${id}`);
  if (tables?.daily) await tx.execute(sql`DELETE FROM daily_entries WHERE rank_player_id = ${id}`);
  await tx.execute(sql`DELETE FROM rank_friends WHERE player_id = ${id} OR friend_id = ${id}`);
  await tx.execute(sql`DELETE FROM rank_invites WHERE from_id = ${id} OR to_id = ${id}`);
  await tx.execute(sql`DELETE FROM rank_presence WHERE player_id = ${id}`);
  await tx.execute(sql`DELETE FROM rank_push_subs WHERE player_id = ${id}`);
  await tx.execute(sql`DELETE FROM rank_password_resets WHERE player_id = ${id}`);
  await tx.execute(sql`DELETE FROM rank_blocks WHERE player_id = ${id} OR blocked_id = ${id}`);
  await tx.execute(sql`DELETE FROM rank_reports WHERE reporter_key = ${id} OR (kind = 'account' AND target_key = ${id})`);
  await tx.execute(sql`DELETE FROM rank_sessions WHERE player_id = ${id}`);
  await tx.execute(sql`DELETE FROM rank_players WHERE id = ${id}`);
  return rooms;
}

/** A mesa guardada tem o nome de quem jogou. Só as encerradas: apagar uma em andamento derrubaria os outros. */
async function clearRooms(tx: any, id: string, source: "match_results" | "daily_entries"): Promise<string[]> {
  const cleared = await tx.execute(sql`
    UPDATE rooms SET game_state = NULL
    WHERE code IN (SELECT room_code FROM ${sql.identifier(source)} WHERE rank_player_id = ${id})
      AND (game_mode = 'daily' OR game_state->>'winnerId' IS NOT NULL)
    RETURNING code
  `);
  return rowsOf(cleared).map((r) => String(r.code));
}

// --- Recuperar a senha -------------------------------------------------------

export const RESET_CODE_MINUTES = 15;
export const RESET_MAX_ATTEMPTS = 5;
export const RESET_MAX_PER_DAY = 5;
const RESET_WAIT_MS = 60_000;
const DAY_MS = 86_400_000;

export type ResetLanguage = "pt" | "es" | "en";

const RESET_MAIL: Record<ResetLanguage, { subject: string; text: (code: string) => string }> = {
  pt: {
    subject: "Código para trocar sua senha do Cunoku",
    text: (code) =>
      `Seu código para criar uma senha nova no Cunoku é:\n\n${code}\n\nEle vale por ${RESET_CODE_MINUTES} minutos e só funciona uma vez.\n\nSe você não pediu, ignore este e-mail: sua senha continua a mesma. Nunca passe este código para ninguém.`,
  },
  es: {
    subject: "Código para cambiar tu contraseña de Cunoku",
    text: (code) =>
      `Tu código para crear una contraseña nueva en Cunoku es:\n\n${code}\n\nVale por ${RESET_CODE_MINUTES} minutos y solo funciona una vez.\n\nSi no lo pediste, ignora este correo: tu contraseña sigue igual. Nunca compartas este código con nadie.`,
  },
  en: {
    subject: "Code to change your Cunoku password",
    text: (code) =>
      `Your code to create a new Cunoku password is:\n\n${code}\n\nIt lasts ${RESET_CODE_MINUTES} minutes and works only once.\n\nIf you didn't ask for it, ignore this email: your password stays the same. Never share this code with anyone.`,
  },
};

// O hash é rápido (o PBKDF2 pesa na CPU do Worker): quem protege o código curto são o prazo e o limite de tentativas
const hashCode = (salt: string, code: string) => hashToken(`${salt}:${code}`);

/**
 * Envia um código para o e-mail da conta. Não diz se a conta existe: quem chama responde sempre igual.
 * No máximo um por minuto e cinco por dia por conta.
 */
export async function requestPasswordReset(
  db: any,
  input: { email: string; language: ResetLanguage },
  send: (message: MailMessage) => Promise<void>,
  now = new Date(),
): Promise<"sent" | "unknown" | "throttled"> {
  const row = await findAccountByEmail(db, input.email);
  if (!row?.email) return "unknown";
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const salt = randomHex(16);
  const hash = await hashCode(salt, code);
  const nowIso = now.toISOString();
  const expires = new Date(now.getTime() + RESET_CODE_MINUTES * 60_000).toISOString();
  const lastMinute = new Date(now.getTime() - RESET_WAIT_MS).toISOString();
  const lastDay = new Date(now.getTime() - DAY_MS).toISOString();
  const saved = rowsOf(
    await db.execute(sql`
      INSERT INTO rank_password_resets AS r (player_id, code_hash, code_salt, expires_at, attempts, sent_at, window_start, sent_count)
      VALUES (${row.id}, ${hash}, ${salt}, ${expires}, 0, ${nowIso}, ${nowIso}, 1)
      ON CONFLICT (player_id) DO UPDATE SET
        code_hash = EXCLUDED.code_hash,
        code_salt = EXCLUDED.code_salt,
        expires_at = EXCLUDED.expires_at,
        attempts = 0,
        sent_at = EXCLUDED.sent_at,
        sent_count = CASE WHEN r.window_start <= ${lastDay} THEN 1 ELSE r.sent_count + 1 END,
        window_start = CASE WHEN r.window_start <= ${lastDay} THEN EXCLUDED.window_start ELSE r.window_start END
      WHERE r.sent_at <= ${lastMinute} AND (r.window_start <= ${lastDay} OR r.sent_count < ${RESET_MAX_PER_DAY})
      RETURNING player_id
    `),
  );
  if (saved.length === 0) return "throttled";
  const mail = RESET_MAIL[input.language];
  await send({ to: row.email, subject: mail.subject, text: mail.text(code) });
  return "sent";
}

/** Troca a senha com o código recebido, sai de todos os aparelhos e entra neste. */
export async function resetPassword(
  db: any,
  input: { email: string; code: string; password: string },
  now = new Date(),
): Promise<AuthResult> {
  const invalidCode: Fail = { error: "invalid_code", status: 400 };
  if (!normalizeEmail(input.email)) return { error: "invalid_email", status: 400 };
  if (!isValidPassword(input.password)) return { error: "invalid_password", status: 400 };
  const row = await findAccountByEmail(db, input.email);
  if (!row) return invalidCode;

  // Conta a tentativa antes de conferir: pedidos simultâneos não ganham palpites extras
  const [reset] = rowsOf(
    await db.execute(sql`
      UPDATE rank_password_resets SET attempts = attempts + 1
      WHERE player_id = ${row.id} AND attempts < ${RESET_MAX_ATTEMPTS} AND expires_at > ${now.toISOString()}
      RETURNING code_hash, code_salt
    `),
  );
  if (!reset || (await hashCode(String(reset.code_salt), input.code.trim())) !== String(reset.code_hash)) return invalidCode;

  const { hash, salt } = await hashPin(input.password);
  const changed = await db.transaction(async (tx: any) => {
    // Expira em vez de apagar: o limite de envios por dia continua valendo
    const used = rowsOf(
      await tx.execute(sql`
        UPDATE rank_password_resets SET expires_at = ${now.toISOString()}
        WHERE player_id = ${row.id} AND code_hash = ${String(reset.code_hash)} AND expires_at > ${now.toISOString()}
        RETURNING player_id
      `),
    );
    if (used.length === 0) return false;
    await tx.execute(sql`
      UPDATE rank_players SET password_hash = ${hash}, password_salt = ${salt}, auth_token_hash = NULL, updated_at = NOW()
      WHERE id = ${row.id}
    `);
    await tx.execute(sql`DELETE FROM rank_sessions WHERE player_id = ${row.id}`);
    return true;
  });
  if (!changed) return invalidCode;
  return row.suspendedAt ? { error: "account_suspended", status: 403 } : startAccountSession(db, row);
}
