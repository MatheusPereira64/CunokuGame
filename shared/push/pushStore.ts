import { sql, type SQL } from "drizzle-orm";
import { sendFcm, type FcmServiceAccount } from "./fcm";
import { sendWebPush, type VapidKeys, type PushOutcome } from "./webPush";

/** Aparelhos/navegadores de cada conta que aceitaram receber avisos com o app fechado. */
export const PUSH_TABLES_SQL: readonly SQL[] = [
  sql`
    CREATE TABLE IF NOT EXISTS rank_push_subs (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      data JSONB NOT NULL,
      lang TEXT NOT NULL DEFAULT 'pt',
      created_at TIMESTAMP DEFAULT NOW()
    )
  `,
  sql`CREATE INDEX IF NOT EXISTS rank_push_subs_player_idx ON rank_push_subs (player_id)`,
];

/** Limite de aparelhos por conta: o mais antigo sai quando passa disso. */
export const MAX_SUBS_PER_ACCOUNT = 8;

export type PushConfig = { vapid?: VapidKeys; fcm?: FcmServiceAccount };
export type PushSubscriptionInput =
  | { kind: "web"; endpoint: string; keys: { p256dh: string; auth: string } }
  | { kind: "fcm"; token: string };
export type PushLang = "pt" | "es" | "en";

type Db = { execute: (query: SQL) => Promise<unknown> };
type Row = Record<string, unknown>;

function rowsOf(result: unknown): Row[] {
  if (Array.isArray(result)) return result as Row[];
  return ((result as { rows?: Row[] })?.rows ?? []) as Row[];
}

/** Id estável da inscrição: o endpoint (web) ou o token (Android). Reinscrever não duplica. */
export function subscriptionId(sub: PushSubscriptionInput): string {
  return sub.kind === "web" ? `web:${sub.endpoint}` : `fcm:${sub.token}`;
}

export async function savePushSubscription(db: Db, playerId: string, sub: PushSubscriptionInput, lang: PushLang): Promise<void> {
  const id = subscriptionId(sub);
  // O mesmo aparelho pode trocar de conta: a inscrição passa para a conta atual
  await db.execute(sql`
    INSERT INTO rank_push_subs (id, player_id, kind, data, lang) VALUES (${id}, ${playerId}, ${sub.kind}, ${JSON.stringify(sub)}::jsonb, ${lang})
    ON CONFLICT (id) DO UPDATE SET player_id = ${playerId}, data = ${JSON.stringify(sub)}::jsonb, lang = ${lang}
  `);
  await db.execute(sql`
    DELETE FROM rank_push_subs WHERE player_id = ${playerId} AND id NOT IN (
      SELECT id FROM rank_push_subs WHERE player_id = ${playerId} ORDER BY created_at DESC LIMIT ${MAX_SUBS_PER_ACCOUNT}
    )
  `);
}

export async function deletePushSubscription(db: Db, playerId: string, sub: PushSubscriptionInput): Promise<void> {
  await db.execute(sql`DELETE FROM rank_push_subs WHERE id = ${subscriptionId(sub)} AND player_id = ${playerId}`);
}

export type PushText = { title: string; body: string };
export type PushNotice = { url: string; tag: string; text: Record<PushLang, PushText> };

function pushLangOf(value: unknown): PushLang {
  return (["pt", "es", "en"].includes(String(value)) ? value : "pt") as PushLang;
}

/** Envia para um aparelho; null quando o servidor não tem chave para esse tipo de aparelho. */
async function sendToDevice(config: PushConfig, sub: PushSubscriptionInput, payload: PushText & { url: string; tag: string }): Promise<PushOutcome | null> {
  try {
    if (sub.kind === "web" && config.vapid) return await sendWebPush(sub, payload, config.vapid);
    if (sub.kind === "fcm" && config.fcm) return await sendFcm(config.fcm, sub.token, payload);
    return null;
  } catch {
    return "failed";
  }
}

/** Manda o aviso para todos os aparelhos da conta; apaga os que não existem mais. */
export async function notifyAccount(db: Db, config: PushConfig, playerId: string, notice: PushNotice): Promise<number> {
  if (!config.vapid && !config.fcm) return 0;
  const rows = rowsOf(await db.execute(sql`SELECT id, kind, data, lang FROM rank_push_subs WHERE player_id = ${playerId}`));
  let sent = 0;
  for (const row of rows) {
    const sub = (typeof row.data === "string" ? JSON.parse(row.data) : row.data) as PushSubscriptionInput;
    const text = notice.text[pushLangOf(row.lang)];
    const outcome = await sendToDevice(config, sub, { ...text, url: notice.url, tag: notice.tag });
    if (outcome === "sent") sent++;
    if (outcome === "gone") await db.execute(sql`DELETE FROM rank_push_subs WHERE id = ${String(row.id)}`);
  }
  return sent;
}

/** Lê as chaves das variáveis de ambiente (Node: process.env; Worker: env). Sem chaves, nada é enviado. */
type PushEnv = { VAPID_PUBLIC_KEY?: string; VAPID_PRIVATE_KEY?: string; VAPID_SUBJECT?: string; FCM_SERVICE_ACCOUNT?: string };

export function pushConfigFromEnv(env: PushEnv): PushConfig {
  const config: PushConfig = {};
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
    config.vapid = {
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
      subject: env.VAPID_SUBJECT || "https://cunoku.cunokugame.workers.dev",
    };
  }
  if (env.FCM_SERVICE_ACCOUNT) {
    try {
      const parsed = JSON.parse(env.FCM_SERVICE_ACCOUNT) as FcmServiceAccount;
      if (parsed.project_id && parsed.client_email && parsed.private_key) config.fcm = parsed;
    } catch {
      // JSON inválido: Android fica sem push, o resto continua
    }
  }
  return config;
}
