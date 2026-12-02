import { b64urlEncode, type PushOutcome } from "./webPush";

/** Campos usados da chave de conta de serviço do Firebase (o JSON baixado no console). */
export type FcmServiceAccount = { project_id: string; client_email: string; private_key: string };

export type FcmMessage = { title: string; body: string; url: string; tag: string };

const enc = new TextEncoder();
const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

function pemToDer(pem: string): Uint8Array {
  const body = pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const raw = atob(body);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** JWT da conta de serviço (RS256) que é trocado por um token de acesso do Google. */
export async function serviceAccountAssertion(account: FcmServiceAccount, now = Date.now()): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey(
    "pkcs8",
    pemToDer(account.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const iat = Math.floor(now / 1000);
  const header = b64urlEncode(enc.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claims = b64urlEncode(enc.encode(JSON.stringify({ iss: account.client_email, scope: SCOPE, aud: TOKEN_URL, iat, exp: iat + 3600 })));
  const signature = new Uint8Array(await globalThis.crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(`${header}.${claims}`)));
  return `${header}.${claims}.${b64urlEncode(signature)}`;
}

let cached: { email: string; token: string; until: number } | null = null;

async function accessToken(account: FcmServiceAccount): Promise<string> {
  const now = Date.now();
  if (cached && cached.email === account.client_email && cached.until > now) return cached.token;
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: await serviceAccountAssertion(account, now),
    }),
  });
  if (!res.ok) throw new Error(`FCM token HTTP ${res.status}`);
  const data = (await res.json()) as { access_token: string; expires_in?: number };
  // Renova um pouco antes de vencer
  cached = { email: account.client_email, token: data.access_token, until: now + ((data.expires_in ?? 3600) - 120) * 1000 };
  return data.access_token;
}

/** Envia para um aparelho Android. "gone" = token não registrado mais (app desinstalado). */
export async function sendFcm(account: FcmServiceAccount, token: string, msg: FcmMessage): Promise<PushOutcome> {
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
    method: "POST",
    headers: { "content-type": "application/json", Authorization: `Bearer ${await accessToken(account)}` },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: msg.title, body: msg.body },
        data: { url: msg.url },
        android: { priority: "high", ttl: "120s", notification: { channel_id: "turn", tag: msg.tag } },
      },
    }),
  });
  if (res.status === 404) return "gone";
  if (res.status === 400) {
    const text = await res.text();
    return /UNREGISTERED|registration-token-not-registered|INVALID_ARGUMENT/.test(text) ? "gone" : "failed";
  }
  return res.ok ? "sent" : "failed";
}

/** Só para os testes: esquece o token de acesso guardado. */
export function resetFcmTokenCache(): void {
  cached = null;
}
