import { api } from "../../shared/routes";
import { recordUsage, usageMetricSchema } from "../../shared/usageMetrics";
import { matchMetricSchema, metricKeysForMatch, metricsSummary, recordMetrics } from "../../shared/metrics";
import {
  bearerToken,
  getLeaderboard,
  getPublicProfile,
  getMe,
  linkRankEmail,
  loginRankPlayer,
  recordRankMatch,
  registerRankPlayer,
  updateRankProfile,
} from "../../shared/rankService";
import { createDb, ensureSchema } from "./db";
import { handleFriendsApi } from "../../shared/friendsApi";
import { handleClubsApi } from "../../shared/clubsApi";
import { handlePushApi } from "../../shared/pushApi";
import { handleAdminApi } from "../../shared/adminApi";
import { handleModerationApi } from "../../shared/moderationApi";
import { handleAccountApi } from "../../shared/accountApi";
import { mailConfigFromEnv } from "../../shared/mail";
import { adminAccessFromEnv } from "../../shared/adminService";
import { notifyAccount, pushConfigFromEnv } from "../../shared/push/pushStore";
import { inviteNotice } from "../../shared/push/notices";
import { createCompetitionStore } from "./storage";
import type { Env } from "./env";
import { corsHeaders } from "./cors";

async function getRankDb(env: Env) {
  const db = createDb(env);
  if (!db) return null;
  await ensureSchema(db);
  return db;
}

type RankJson = (data: unknown, status?: number) => Response;
type RankDb = NonNullable<Awaited<ReturnType<typeof getRankDb>>>;
type RankResult = { error: string; status: number } | object;
type RouteCtx = { request: Request; db: RankDb; json: RankJson; token: string | null };
type RouteHandler = (ctx: RouteCtx) => Promise<Response>;

/** Resultado de um serviço do ranking: erro vira { message } com o status dele. */
function reply(json: RankJson, result: RankResult, okStatus = 200): Response {
  if ("error" in result) return json({ message: result.error }, result.status);
  return json(result, okStatus);
}

/** Rota que exige o token do jogador logado. */
function authed(run: (ctx: RouteCtx & { token: string }) => Promise<Response>): RouteHandler {
  return (ctx) => (ctx.token ? run({ ...ctx, token: ctx.token }) : Promise.resolve(ctx.json({ message: "unauthorized" }, 401)));
}

function searchParam(request: Request, name: string, fallback: string): number {
  return Number(new URL(request.url).searchParams.get(name) || fallback);
}

/** Rotas exatas: "MÉTODO caminho" → handler. */
const RANK_ROUTES: Record<string, RouteHandler> = {
  [`POST ${api.rank.register.path}`]: async ({ request, db, json }) =>
    reply(json, await registerRankPlayer(db, api.rank.register.input.parse(await request.json())), 201),
  [`POST ${api.rank.login.path}`]: async ({ request, db, json }) =>
    reply(json, await loginRankPlayer(db, api.rank.login.input.parse(await request.json()))),
  [`POST ${api.metrics.match.path}`]: async ({ request, db, json }) => {
    const parsed = matchMetricSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return json({ message: "Invalid metric" }, 400);
    await recordMetrics(db, new Date().toISOString().slice(0, 10), metricKeysForMatch(parsed.data));
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  },
  [`POST ${api.metrics.usage.path}`]: async ({ request, db, json }) => {
    const parsed = usageMetricSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return json({ message: "Invalid metric" }, 400);
    await recordUsage(db, parsed.data);
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  },
  [`GET ${api.metrics.summary.path}`]: async ({ request, db, json }) => json(await metricsSummary(db, searchParam(request, "days", "30"))),
  [`GET ${api.rank.leaderboard.path}`]: async ({ request, db, json }) =>
    json({ entries: await getLeaderboard(db, searchParam(request, "limit", "50")) }),
  [`GET ${api.rank.me.path}`]: authed(async ({ db, json, token }) => reply(json, await getMe(db, token))),
  [`PATCH ${api.rank.profile.path}`]: authed(async ({ request, db, json, token }) =>
    reply(json, await updateRankProfile(db, token, api.rank.profile.input.parse(await request.json()))),
  ),
  [`POST ${api.rank.linkEmail.path}`]: authed(async ({ request, db, json, token }) =>
    reply(json, await linkRankEmail(db, token, api.rank.linkEmail.input.parse(await request.json()))),
  ),
  [`POST ${api.rank.matchResult.path}`]: authed(async ({ request, db, json, token }) =>
    reply(json, await recordRankMatch(db, token, api.rank.matchResult.input.parse(await request.json()))),
  ),
};

/** Cada sala guarda a própria cópia da mesa: apaga essa cópia e devolve os códigos apagados (sala em uso fica). */
export async function forgetRooms(env: Env, codes: string[]): Promise<string[]> {
  const forgotten: string[] = [];
  for (let i = 0; i < codes.length; i += 20) {
    const group = codes.slice(i, i + 20).map((code) =>
      env.ROOM.get(env.ROOM.idFromName(code)).fetch(new Request("https://room.internal/forget", { method: "POST" })),
    );
    const results = await Promise.allSettled(group);
    results.forEach((r, n) => {
      if (r.status === "fulfilled" && r.value.ok) forgotten.push(codes[i + n]!);
    });
    const failed = results.filter((r) => r.status === "rejected").length;
    if (failed > 0) console.warn(`forget room failed for ${failed} rooms`);
  }
  return forgotten;
}

type Background = (work: Promise<unknown>) => void;

async function dispatchRankRoute(request: Request, env: Env, db: RankDb, path: string, method: string, json: RankJson, background: Background): Promise<Response | null> {
  const ctx: RouteCtx = { request, db, json, token: bearerToken(request.headers.get("authorization")) };
  const pushConfig = pushConfigFromEnv(env);
  const common = { db, method, path, token: ctx.token, readBody: () => request.json() };
  const access = adminAccessFromEnv(env);
  const account = await handleAccountApi({ ...common, access, mail: mailConfigFromEnv(env), background, onRoomsCleared: (codes) => background(forgetRooms(env, codes)) });
  if (account) return json(account.body, account.status);
  const admin = await handleAdminApi({ ...common, access, searchParams: new URL(request.url).searchParams });
  if (admin) return json(admin.body, admin.status);
  const moderation = await handleModerationApi({ ...common, access });
  if (moderation) return json(moderation.body, moderation.status);
  const push = await handlePushApi({ ...common, config: pushConfig });
  if (push) return json(push.body, push.status);
  const clubs = await handleClubsApi({ ...common, getWeekResults: (week) => createCompetitionStore(env).getResultsForWeek(week) });
  if (clubs) return json(clubs.body, clubs.status);
  // O push do convite termina antes da resposta: sem waitUntil aqui, o Worker cortaria o envio
  let invitePush: Promise<unknown> | undefined;
  const friends = await handleFriendsApi({
    ...common,
    getWeekResults: (week) => createCompetitionStore(env).getResultsForWeek(week),
    onInvite: (friendId, fromName, room) => {
      invitePush = notifyAccount(db, pushConfig, friendId, inviteNotice(fromName, room)).catch(() => undefined);
    },
  });
  await invitePush;
  if (friends) return json(friends.body, friends.status);
  const handler = RANK_ROUTES[`${method} ${path}`];
  if (handler) return handler(ctx);
  if (method === "GET" && path.startsWith(api.profile.view.path)) {
    const profile = await getPublicProfile(db, decodeURIComponent(path.slice(api.profile.view.path.length)));
    return profile ? json({ profile }) : json({ message: "Profile not found" }, 404);
  }
  return null;
}

export async function handleRankApi(request: Request, env: Env, path: string, method: string, background: Background): Promise<Response | null> {
  if (!path.startsWith("/api/rank")) return null;

  const headers = {
    "content-type": "application/json; charset=utf-8",
    ...corsHeaders(request),
  };
  const json: RankJson = (data, status = 200) =>
    new Response(JSON.stringify(data), { status, headers });

  const db = await getRankDb(env);
  if (!db) {
    return json({ message: "Database unavailable" }, 503);
  }

  try {
    const handled = await dispatchRankRoute(request, env, db, path, method, json, background);
    if (handled) return handled;
  } catch (err: any) {
    return json({ message: err?.message || "Invalid input" }, 400);
  }

  return json({ message: "Not found" }, 404);
}
