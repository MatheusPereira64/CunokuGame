import type { Hyperdrive } from "@cloudflare/workers-types";

export type Env = {
  ASSETS: Fetcher;
  ROOM: DurableObjectNamespace;
  MATCH_QUEUE: DurableObjectNamespace;
  HYPERDRIVE?: Hyperdrive;
  /** Fallback quando Hyperdrive não está configurado (dev / Neon direto). */
  DATABASE_URL?: string;
  /** Web Push: chave pública (var) e privada (secret). Sem elas, nenhum aviso com o app fechado. */
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  /** Android: JSON da conta de serviço do Firebase (secret) */
  FCM_SERVICE_ACCOUNT?: string;
  /** IDs de conta (separados por vírgula) que veem o painel /admin. Sem a variável, ninguém vê. */
  ADMIN_PLAYER_IDS?: string;
  /** E-mails (separados por vírgula) das contas que veem o painel /admin */
  ADMIN_EMAILS?: string;
  /** Recuperação de senha: chave da Brevo e endereço que envia (secrets). Sem as duas, fica desligada. */
  BREVO_API_KEY?: string;
  MAIL_FROM?: string;
};
