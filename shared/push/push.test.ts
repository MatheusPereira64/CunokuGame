import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createECDH, generateKeyPairSync, randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { sql } from "drizzle-orm";
import { resetFcmTokenCache, sendFcm, serviceAccountAssertion } from "./fcm";
import { notifyAccount, pushConfigFromEnv, PUSH_TABLES_SQL, savePushSubscription, type PushNotice } from "./pushStore";
import { b64urlDecode, b64urlEncode } from "./webPush";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const account = { project_id: "cunoku-test", client_email: "push@cunoku-test.iam.gserviceaccount.com", private_key: privateKey };

const notice: PushNotice = {
  url: "/game/ABCD",
  tag: "turn-ABCD",
  text: { pt: { title: "Sua vez!", body: "pt" }, es: { title: "¡Tu turno!", body: "es" }, en: { title: "Your turn!", body: "en" } },
};

afterEach(() => {
  vi.unstubAllGlobals();
  resetFcmTokenCache();
});

describe("FCM", () => {
  it("assina a conta de serviço (RS256) para pedir o token do Google", async () => {
    const jwt = await serviceAccountAssertion(account, 2_000_000_000);
    const [h, c, s] = jwt.split(".");
    const claims = JSON.parse(new TextDecoder().decode(b64urlDecode(c!)));
    expect(claims).toMatchObject({ iss: account.client_email, aud: "https://oauth2.googleapis.com/token", exp: 2_000_000 + 3600 });
    const der = Uint8Array.from(atob(publicKey.replace(/-----[^-]+-----|\s/g, "")), (ch) => ch.charCodeAt(0));
    const pub = await crypto.subtle.importKey("spki", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    expect(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", pub, b64urlDecode(s!), new TextEncoder().encode(`${h}.${c}`))).toBe(true);
  });

  it("pede o token uma vez e envia com prioridade alta; token inválido vira 'gone'", async () => {
    const calls: { url: string; body: string }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, body: String(init.body) });
      if (url.includes("oauth2")) return new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }));
      if (calls.filter((c) => c.url.includes("messages:send")).length === 2) {
        return new Response(JSON.stringify({ error: { status: "NOT_FOUND", details: [{ errorCode: "UNREGISTERED" }] } }), { status: 404 });
      }
      return new Response("{}");
    });
    const msg = { title: "Sua vez!", body: "Sala ABCD", url: "/game/ABCD", tag: "turn-ABCD" };
    expect(await sendFcm(account, "device-1", msg)).toBe("sent");
    expect(await sendFcm(account, "device-2", msg)).toBe("gone");
    expect(calls.filter((c) => c.url.includes("oauth2"))).toHaveLength(1);
    const sent = JSON.parse(calls[1]!.body);
    expect(sent.message).toMatchObject({ token: "device-1", data: { url: "/game/ABCD" }, android: { priority: "high" } });
    expect(calls[1]!.url).toBe("https://fcm.googleapis.com/v1/projects/cunoku-test/messages:send");
  });
});

describe("inscrições de push por conta", () => {
  let db: ReturnType<typeof drizzle>;
  beforeEach(async () => {
    db = drizzle(new PGlite());
    for (const s of PUSH_TABLES_SQL) await db.execute(s);
  });

  const webSub = () => {
    const ua = createECDH("prime256v1");
    ua.generateKeys();
    return { kind: "web" as const, endpoint: `https://push.example.com/${randomBytes(4).toString("hex")}`, keys: { p256dh: b64urlEncode(ua.getPublicKey()), auth: b64urlEncode(randomBytes(16)) } };
  };

  it("reinscrever o mesmo aparelho não duplica e troca de conta", async () => {
    const sub = webSub();
    await savePushSubscription(db, "ana", sub, "pt");
    await savePushSubscription(db, "ana", sub, "en");
    await savePushSubscription(db, "bia", sub, "es");
    const rows = (await db.execute(sql`SELECT player_id, lang FROM rank_push_subs`)).rows;
    expect(rows).toEqual([{ player_id: "bia", lang: "es" }]);
  });

  it("manda no idioma de cada aparelho e apaga o que o navegador descartou", async () => {
    const vapidPair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"])) as CryptoKeyPair;
    const config = {
      vapid: {
        publicKey: b64urlEncode(new Uint8Array(await crypto.subtle.exportKey("raw", vapidPair.publicKey))),
        privateKey: (await crypto.subtle.exportKey("jwk", vapidPair.privateKey)).d!,
        subject: "https://cunoku.test",
      },
    };
    const alive = webSub();
    const dead = webSub();
    await savePushSubscription(db, "ana", alive, "en");
    await savePushSubscription(db, "ana", dead, "pt");
    await savePushSubscription(db, "ana", { kind: "fcm", token: "sem-config" }, "pt");
    const hits: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      hits.push(url);
      expect((init.headers as Record<string, string>)["Content-Encoding"]).toBe("aes128gcm");
      return new Response(null, { status: url === dead.endpoint ? 410 : 201 });
    });
    expect(await notifyAccount(db, config, "ana", notice)).toBe(1);
    expect(hits.sort()).toEqual([alive.endpoint, dead.endpoint].sort());
    const left = (await db.execute(sql`SELECT id FROM rank_push_subs ORDER BY id`)).rows.map((r) => r.id);
    expect(left).toEqual(["fcm:sem-config", `web:${alive.endpoint}`]);
  });

  it("sem chaves configuradas não envia nada", async () => {
    expect(pushConfigFromEnv({})).toEqual({});
    expect(pushConfigFromEnv({ FCM_SERVICE_ACCOUNT: "não é json" })).toEqual({});
    await savePushSubscription(db, "ana", webSub(), "pt");
    expect(await notifyAccount(db, {}, "ana", notice)).toBe(0);
  });
});
