#!/usr/bin/env node
/**
 * Configura os avisos com o app fechado no Worker da Cloudflare (secrets), sem mostrar a chave privada.
 *
 *   node script/setup-push.mjs                       → gera as chaves do Web Push (VAPID) e grava como secrets
 *   node script/setup-push.mjs caminho/conta.json    → também grava a conta de serviço do Firebase (Android)
 *
 * Precisa do wrangler logado (npx wrangler login). Rodar de novo troca as chaves do Web Push,
 * e quem já tinha ligado os avisos no navegador precisa ligar de novo.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";

function b64url(bytes) {
  return Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function putSecret(name, value) {
  // O valor vai pela entrada padrão: não aparece no terminal nem no histórico
  const result = spawnSync("npx", ["wrangler", "secret", "put", name], { input: value, stdio: ["pipe", "inherit", "inherit"], shell: true });
  if (result.status !== 0) {
    console.error(`\nFalhou ao gravar ${name}. Confira se o wrangler está logado (npx wrangler login).`);
    process.exit(1);
  }
}

const serviceAccountPath = process.argv[2];
if (serviceAccountPath) {
  const json = readFileSync(serviceAccountPath, "utf8");
  const parsed = JSON.parse(json);
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    console.error("Esse arquivo não parece a chave da conta de serviço do Firebase (faltam project_id, client_email ou private_key).");
    process.exit(1);
  }
}

const pair = await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const publicKey = b64url(new Uint8Array(await webcrypto.subtle.exportKey("raw", pair.publicKey)));
const privateKey = (await webcrypto.subtle.exportKey("jwk", pair.privateKey)).d;

console.log("Gravando as chaves do Web Push na Cloudflare…");
putSecret("VAPID_PUBLIC_KEY", publicKey);
putSecret("VAPID_PRIVATE_KEY", privateKey);
putSecret("VAPID_SUBJECT", "https://cunoku.cunokugame.workers.dev");

if (serviceAccountPath) {
  console.log("Gravando a conta de serviço do Firebase…");
  putSecret("FCM_SERVICE_ACCOUNT", readFileSync(serviceAccountPath, "utf8"));
}

console.log(`\nPronto. Chave pública do Web Push (não é segredo): ${publicKey}`);
console.log("Os secrets valem a partir do próximo acesso; não precisa publicar de novo.");
