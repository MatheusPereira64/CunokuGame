import { z } from "zod";
import { api } from "./routes";
import { getPlayerByToken } from "./rankService";
import { deletePushSubscription, savePushSubscription, type PushConfig } from "./push/pushStore";

const subscriptionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("web"),
    endpoint: z.string().url().max(1000),
    keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
  }),
  z.object({ kind: z.literal("fcm"), token: z.string().min(10).max(4096) }),
]);
const subscribeBody = z.object({ subscription: subscriptionSchema, lang: z.enum(["pt", "es", "en"]).default("pt") });
const unsubscribeBody = z.object({ subscription: subscriptionSchema });

type Reply = { status: number; body: unknown };

/** Rotas do push, iguais no servidor Node e no Worker. Devolve null fora delas. */
export async function handlePushApi(args: {
  db: any;
  method: string;
  path: string;
  token: string | null;
  readBody: () => Promise<unknown>;
  config: PushConfig;
}): Promise<Reply | null> {
  const { db, method, path, token, config } = args;
  const routes = api.push;
  if (method === "GET" && path === routes.config.path) {
    return { status: 200, body: { vapidPublicKey: config.vapid?.publicKey ?? null, fcm: !!config.fcm } };
  }
  if (path !== routes.subscribe.path && path !== routes.unsubscribe.path) return null;
  if (method !== "POST") return { status: 405, body: { message: "Method not allowed" } };
  const me = token ? await getPlayerByToken(db, token) : null;
  if (!me) return { status: 401, body: { message: "unauthorized" } };
  if (path === routes.subscribe.path) {
    const body = subscribeBody.parse(await args.readBody());
    await savePushSubscription(db, me.id, body.subscription, body.lang);
  } else {
    await deletePushSubscription(db, me.id, unsubscribeBody.parse(await args.readBody()).subscription);
  }
  return { status: 200, body: { ok: true } };
}
