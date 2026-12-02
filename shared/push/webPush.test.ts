import { describe, expect, it } from "vitest";
import { createECDH, randomBytes } from "node:crypto";
// @ts-expect-error sem tipos: biblioteca de referência do Web Push, usada só para decifrar no teste
import ece from "http_ece";
import { b64urlDecode, b64urlEncode, encryptPayload, vapidAuthorization } from "./webPush";

function browserKeys() {
  const ua = createECDH("prime256v1");
  ua.generateKeys();
  const auth = randomBytes(16);
  return { ua, auth, sub: { endpoint: "https://push.example.com/abc", keys: { p256dh: b64urlEncode(ua.getPublicKey()), auth: b64urlEncode(auth) } } };
}

describe("Web Push", () => {
  it("o navegador decifra o que o servidor cifrou (aes128gcm)", async () => {
    const { ua, auth, sub } = browserKeys();
    const message = JSON.stringify({ title: "Sua vez!", url: "/game/ABCD" });
    const body = await encryptPayload(sub, new TextEncoder().encode(message));
    const plain = ece.decrypt(Buffer.from(body), { version: "aes128gcm", privateKey: ua, authSecret: auth });
    expect(plain.toString("utf8")).toBe(message);
  });

  it("assina o VAPID com a chave privada e aponta para o serviço de push", async () => {
    const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
    const publicKey = b64urlEncode(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)));
    const header = await vapidAuthorization("https://fcm.googleapis.com/fcm/send/xyz", { publicKey, privateKey: jwk.d!, subject: "https://cunoku.test" }, 1_000_000_000);
    const [, token, k] = /^vapid t=([^,]+), k=(.+)$/.exec(header)!;
    expect(k).toBe(publicKey);
    const [h, c, s] = token!.split(".");
    const claims = JSON.parse(new TextDecoder().decode(b64urlDecode(c!)));
    expect(claims).toEqual({ aud: "https://fcm.googleapis.com", exp: 1_000_000 + 12 * 3600, sub: "https://cunoku.test" });
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pair.publicKey, b64urlDecode(s!), new TextEncoder().encode(`${h}.${c}`));
    expect(ok).toBe(true);
  });
});
