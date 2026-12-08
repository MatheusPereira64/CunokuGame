import { api } from "./routes";
import { getPlayerByToken } from "./rankService";
import { activeRooms, adminAccounts, adminOverview, isAdminAccount, type AccountSort, type AdminAccess } from "./adminService";

type Reply = { status: number; body: unknown };

const SORTS: readonly AccountSort[] = ["new", "games", "seen"];

/**
 * Rotas do painel de administração, iguais no servidor Node e no Worker.
 * Devolve null quando o caminho não é do painel.
 */
export async function handleAdminApi(args: {
  db: any;
  method: string;
  path: string;
  token: string | null;
  /** Contas que podem ver o painel (ADMIN_PLAYER_IDS e ADMIN_EMAILS) */
  access: AdminAccess;
  searchParams: URLSearchParams;
  now?: Date;
}): Promise<Reply | null> {
  const { db, method, path, token } = args;
  const routes = api.admin;
  const known = [routes.check.path, routes.overview.path, routes.accounts.path, routes.rooms.path];
  if (!known.includes(path)) return null;
  if (method !== "GET") return { status: 405, body: { message: "Method not allowed" } };
  if (!token) return { status: 401, body: { message: "unauthorized" } };
  const me = await getPlayerByToken(db, token);
  if (!me) return { status: 401, body: { message: "unauthorized" } };
  const isAdmin = isAdminAccount(args.access, me);
  // Quem não é admin só descobre o próprio ID, para poder se cadastrar na variável
  if (path === routes.check.path) return { status: 200, body: { admin: isAdmin, playerId: me.id } };
  if (!isAdmin) return { status: 403, body: { message: "forbidden" } };

  const now = args.now ?? new Date();
  if (path === routes.overview.path) return { status: 200, body: await adminOverview(db, now) };
  if (path === routes.rooms.path) return { status: 200, body: { rooms: await activeRooms(db, now) } };
  const sortParam = args.searchParams.get("sort") as AccountSort | null;
  const accounts = await adminAccounts(db, {
    query: args.searchParams.get("q") ?? "",
    sort: sortParam && SORTS.includes(sortParam) ? sortParam : "new",
  });
  return { status: 200, body: { accounts } };
}
