import { api } from "./routes";
import type { AdminAccess } from "./adminService";
import { deleteAccount, requestPasswordReset, resetPassword } from "./accountService";
import { sendMail, type MailConfig, type MailMessage } from "./mail";

type Reply = { status: number; body: unknown };

/**
 * Exclusão de conta e recuperação de senha, iguais no servidor Node e no Worker.
 * Devolve null quando o caminho não é daqui.
 */
export async function handleAccountApi(args: {
  db: any;
  method: string;
  path: string;
  token: string | null;
  readBody: () => Promise<unknown>;
  /** Contas de administrador, que não podem ser excluídas por aqui */
  access: AdminAccess;
  /** null: sem serviço de e-mail, a recuperação fica desligada */
  mail: MailConfig | null;
  /** Termina o trabalho depois da resposta (waitUntil no Worker) */
  background: (work: Promise<unknown>) => void;
  onRoomsCleared?: (codes: string[]) => void;
  send?: (message: MailMessage) => Promise<void>;
}): Promise<Reply | null> {
  const { db, method, path, mail } = args;
  const routes = api.account;
  const route = Object.values(routes).find((r) => r.path === path);
  if (!route) return null;
  if (method !== route.method) return { status: 405, body: { message: "Method not allowed" } };

  if (path === routes.options.path) return { status: 200, body: { passwordReset: mail !== null } };

  const raw = await args.readBody().catch(() => null);
  if (path === routes.remove.path) {
    const input = routes.remove.input.safeParse(raw);
    if (!input.success) return invalid;
    return toReply(await deleteAccount(db, args.token, input.data, args.access, args.onRoomsCleared));
  }

  if (!mail) return { status: 503, body: { message: "mail_unavailable" } };
  if (path === routes.forgot.path) {
    const input = routes.forgot.input.safeParse(raw);
    if (!input.success) return invalid;
    const send = args.send ?? ((message: MailMessage) => sendMail(mail, message));
    // Responde antes de procurar a conta: nem o conteúdo nem o tempo da resposta dizem se ela existe
    args.background(
      requestPasswordReset(db, input.data, send).catch((err: unknown) =>
        console.warn("password reset mail failed:", err instanceof Error ? err.message : "unknown error"),
      ),
    );
    return { status: 202, body: { ok: true } };
  }
  const input = routes.reset.input.safeParse(raw);
  if (!input.success) return invalid;
  return toReply(await resetPassword(db, input.data));
}

const invalid: Reply = { status: 400, body: { message: "invalid_input" } };

function toReply(result: object | { error: string; status: number }): Reply {
  if ("error" in result) return { status: (result as { status: number }).status, body: { message: result.error } };
  return { status: 200, body: result };
}
