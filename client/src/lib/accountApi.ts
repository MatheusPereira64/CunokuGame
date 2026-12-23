import { apiUrl } from "./gameServer";
import { getRankToken } from "./rankAuth";

/** Chamada em nome da conta do ranking. O erro leva o código que o servidor mandou. */
export async function accountCall<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getRankToken();
  if (!token) throw new Error("unauthorized");
  const res = await fetch(apiUrl(path), {
    ...init,
    headers: { "content-type": "application/json", Authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (!res.ok) throw new Error(body.message || `HTTP ${res.status}`);
  return body;
}

export const accountPost = <T>(path: string, body: unknown = {}) =>
  accountCall<T>(path, { method: "POST", body: JSON.stringify(body) });
