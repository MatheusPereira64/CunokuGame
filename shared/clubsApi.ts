import { z } from "zod";
import { api } from "./routes";
import { weekKey, type ScoredResult } from "./competition";
import { getPlayerByToken } from "./rankService";
import { clubsWeekStandings, createClub, joinClub, kickMember, leaveClub, myClub } from "./clubsService";

const nameBody = z.object({ name: z.string().min(1).max(60) });
const codeBody = z.object({ code: z.string().min(1).max(12) });
const nicknameBody = z.object({ nickname: z.string().min(1).max(40) });

type Reply = { status: number; body: unknown };
type Result = { error: string; status: number } | object;

function reply(result: Result, okStatus = 200): Reply {
  if ("error" in result) return { status: result.status, body: { message: result.error } };
  return { status: okStatus, body: result };
}

/**
 * Rotas de clubes, iguais no servidor Node e no Worker. Todas exigem a conta do ranking.
 * Devolve null quando o caminho não é de clubes.
 */
export async function handleClubsApi(args: {
  db: any;
  method: string;
  path: string;
  token: string | null;
  readBody: () => Promise<unknown>;
  /** Resultados da liga na semana (pontos dos clubes) */
  getWeekResults: (week: string) => Promise<ScoredResult[]>;
  now?: Date;
}): Promise<Reply | null> {
  const { db, method, path, token } = args;
  const routes = api.clubs;
  const known = [routes.mine.path, routes.create.path, routes.join.path, routes.leave.path, routes.kick.path, routes.week.path];
  if (!known.includes(path)) return null;
  if (!token) return { status: 401, body: { message: "unauthorized" } };
  const me = await getPlayerByToken(db, token);
  if (!me) return { status: 401, body: { message: "unauthorized" } };
  // Clube aparece por nome: quem ainda não escolheu o @usuário não entra
  if (!me.nickname) return { status: 403, body: { message: "nickname_required" } };
  const now = args.now ?? new Date();
  const week = () => args.getWeekResults(weekKey(now));

  if (method === "GET" && path === routes.mine.path) return reply(await myClub(db, me.id, await week(), now));
  if (method === "GET" && path === routes.week.path) return reply({ week: weekKey(now), rows: await clubsWeekStandings(db, me.id, await week()) });
  if (method !== "POST") return { status: 405, body: { message: "Method not allowed" } };
  if (path === routes.create.path) return reply(await createClub(db, me.id, nameBody.parse(await args.readBody()).name), 201);
  if (path === routes.join.path) return reply(await joinClub(db, me.id, codeBody.parse(await args.readBody()).code));
  if (path === routes.leave.path) return reply(await leaveClub(db, me.id));
  if (path === routes.kick.path) return reply(await kickMember(db, me.id, nicknameBody.parse(await args.readBody()).nickname));
  return { status: 405, body: { message: "Method not allowed" } };
}
