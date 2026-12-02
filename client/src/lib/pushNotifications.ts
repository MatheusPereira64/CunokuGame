import { Capacitor } from "@capacitor/core";
import { api } from "@shared/routes";
import { apiUrl } from "./gameServer";
import { getRankToken } from "./rankAuth";

/**
 * Avisos com o app fechado ("sua vez" e convites de amigos), atrelados à conta do ranking.
 * Site/PWA: Web Push. Android: Firebase (só quando o build tem o google-services.json).
 */

const ENABLED_KEY = "cunoku_push_enabled";

type PushConfigReply = { vapidPublicKey: string | null; fcm: boolean };
type Subscription = { kind: "web"; endpoint: string; keys: { p256dh: string; auth: string } } | { kind: "fcm"; token: string };

/** O APK foi gerado com o Firebase configurado (VITE_FCM_ENABLED=1 no build). */
const nativeFcmBuilt = import.meta.env.VITE_FCM_ENABLED === "1";

export type PushSupport = "web" | "android" | "unsupported";

export function pushSupport(): PushSupport {
  if (Capacitor.isNativePlatform()) return Capacitor.getPlatform() === "android" && nativeFcmBuilt ? "android" : "unsupported";
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return "unsupported";
  }
  return "web";
}

export function isPushEnabled(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) === "1";
  } catch {
    return false;
  }
}

function setEnabled(on: boolean) {
  try {
    if (on) localStorage.setItem(ENABLED_KEY, "1");
    else localStorage.removeItem(ENABLED_KEY);
  } catch {
    /* sem armazenamento: o estado só não é lembrado */
  }
}

async function authed(path: string, body: unknown): Promise<void> {
  const token = getRankToken();
  if (!token) throw new Error("unauthorized");
  const res = await fetch(apiUrl(path), {
    method: "POST",
    headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

async function fetchConfig(): Promise<PushConfigReply> {
  const res = await fetch(apiUrl(api.push.config.path));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as PushConfigReply;
}

function keyBytes(base64url: string): Uint8Array {
  const b64 = base64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (base64url.length % 4)) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

async function webSubscription(vapidPublicKey: string): Promise<Subscription> {
  const reg = await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  const sub = existing ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidPublicKey) }));
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  return { kind: "web", endpoint: json.endpoint, keys: json.keys };
}

async function androidSubscription(): Promise<Subscription> {
  const { PushNotifications } = await import("@capacitor/push-notifications");
  await PushNotifications.createChannel({ id: "turn", name: "Sua vez", importance: 5, visibility: 1, vibration: true });
  return new Promise<Subscription>((resolve, reject) => {
    void PushNotifications.addListener("registration", (token) => resolve({ kind: "fcm", token: token.value }));
    void PushNotifications.addListener("registrationError", (err) => reject(new Error(err.error)));
    void PushNotifications.register();
  });
}

export type EnableResult = "enabled" | "denied" | "unavailable";

/** Pede permissão, inscreve o aparelho e manda para o servidor. */
export async function enablePush(lang: string): Promise<EnableResult> {
  const support = pushSupport();
  if (support === "unsupported") return "unavailable";
  const config = await fetchConfig();
  let subscription: Subscription;
  if (support === "web") {
    if (!config.vapidPublicKey) return "unavailable";
    if ((await Notification.requestPermission()) !== "granted") return "denied";
    subscription = await webSubscription(config.vapidPublicKey);
  } else {
    if (!config.fcm) return "unavailable";
    const { PushNotifications } = await import("@capacitor/push-notifications");
    if ((await PushNotifications.requestPermissions()).receive !== "granted") return "denied";
    subscription = await androidSubscription();
  }
  await authed(api.push.subscribe.path, { subscription, lang });
  setEnabled(true);
  return "enabled";
}

/** Desliga: tira o aparelho da conta (a permissão do sistema continua com o usuário). */
export async function disablePush(): Promise<void> {
  setEnabled(false);
  if (pushSupport() !== "web") return;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return;
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await authed(api.push.unsubscribe.path, { subscription: { kind: "web", endpoint: json.endpoint, keys: json.keys } }).catch(() => undefined);
  await sub.unsubscribe().catch(() => undefined);
}

/**
 * Ao abrir o app com os avisos ligados, reenvia a inscrição: o navegador ou o Firebase podem
 * ter trocado o token, e a conta logada pode ser outra.
 */
export async function refreshPushSubscription(lang: string): Promise<void> {
  if (!isPushEnabled() || !getRankToken() || pushSupport() === "unsupported") return;
  if (pushSupport() === "web" && Notification.permission !== "granted") return;
  await enablePush(lang).catch(() => undefined);
}

/** Toque na notificação no Android: abre a sala do aviso. */
export async function listenNativePushTaps(open: (url: string) => void): Promise<() => void> {
  if (pushSupport() !== "android") return () => undefined;
  const { PushNotifications } = await import("@capacitor/push-notifications");
  const handle = await PushNotifications.addListener("pushNotificationActionPerformed", (action) => {
    const url = (action.notification.data as { url?: string } | undefined)?.url;
    if (url && url.startsWith("/")) open(url);
  });
  return () => void handle.remove();
}
