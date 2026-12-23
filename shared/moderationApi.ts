import { api } from "./routes";
import { isAdminAccount, type AdminAccess } from "./adminService";
import { getPlayerByToken } from "./rankService";
import {
  blockByNickname,
  listBlocked,
  moderate,
  openReports,
  reportAccount,
  reportClub,
  unblock,
} from "./moderationService";

type Reply = { status: number; body: unknown };

const invalid: Reply = { status: 400, body: { message: "invalid_input" } };

function toReply(result: object | { error: string; status: number }): Reply {
  if ("error" in result) return { status: (result as { status: number }).status, body: { message: result.error } };
  return { status: 200, body: result };
}

/**
 * Denunciar e bloquear fora da mesa, e a fila de denúncias do painel. Igual no servidor Node e no Worker.
 * Devolve null quando o caminho não é daqui.
 */
export async function handleModerationApi(args: {
  db: any;
  method: string;
  path: string;
  token: string | null;
  readBody: () => Promise<unknown>;
  /** Contas que cuidam das denúncias (as mesmas do painel) */
  access: AdminAccess;
}): Promise<Reply | null> {
  const { db, method, path, token, access } = args;
  const routes = api.moderation;
  const route = Object.values(routes).find((r) => r.path === path);
  if (!route) return null;
  if (method !== route.method) return { status: 405, body: { message: "Method not allowed" } };
  const me = token ? await getPlayerByToken(db, token) : null;
  if (!me) return { status: 401, body: { message: "unauthorized" } };

  if (path === routes.blocked.path) return { status: 200, body: { blocked: await listBlocked(db, me.id) } };
  if (path === routes.reports.path) {
    if (!isAdminAccount(access, me)) return { status: 403, body: { message: "forbidden" } };
    return { status: 200, body: { targets: await openReports(db) } };
  }

  const raw = await args.readBody().catch(() => null);
  if (path === routes.report.path) {
    const input = routes.report.input.safeParse(raw);
    if (!input.success) return invalid;
    const { nickname, club, reason } = input.data;
    if (club !== undefined) return toReply(await reportClub(db, me.id, club));
    return nickname === undefined ? invalid : toReply(await reportAccount(db, me.id, nickname, reason));
  }
  if (path === routes.block.path) {
    const input = routes.block.input.safeParse(raw);
    return input.success ? toReply(await blockByNickname(db, me.id, input.data.nickname)) : invalid;
  }
  if (path === routes.unblock.path) {
    const input = routes.unblock.input.safeParse(raw);
    return input.success ? toReply(await unblock(db, me.id, input.data.blockId)) : invalid;
  }
  if (!isAdminAccount(access, me)) return { status: 403, body: { message: "forbidden" } };
  const input = routes.decide.input.safeParse(raw);
  if (!input.success) return invalid;
  return toReply(await moderate(db, input.data, (account) => isAdminAccount(access, account)));
}
