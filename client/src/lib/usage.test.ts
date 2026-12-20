import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GameState, Player } from "@shared/schema";
import { usageMetricSchema } from "@shared/usageMetrics";

function memoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
}

/** Object.keys(localStorage) lista as chaves, como no navegador. */
function browserStorage() {
  const base = memoryStorage();
  const keys = new Set<string>();
  return new Proxy(base, {
    get: (target, prop) =>
      prop === "setItem" ? (k: string, v: string) => (keys.add(k), target.setItem(k, v)) : target[prop as keyof typeof target],
    ownKeys: () => [...keys],
    getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
  });
}

const player = (id: string, isBot = false) => ({ id, name: id, isBot, isConnected: true, hand: [], score: 0, knownCards: {} }) as Player;
const table = (patch: Partial<GameState> = {}) =>
  ({ players: [player("me"), player("bot", true)], turnPhase: "draw", round: 1, winnerId: null, ...patch }) as GameState;

let sent: { event: string; day: string }[];
let online: boolean;
let nav: Record<string, unknown>;

beforeEach(() => {
  sent = [];
  online = true;
  nav = { userAgent: "Mozilla/5.0 Chrome/140", onLine: true };
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.stubGlobal("localStorage", browserStorage());
  vi.stubGlobal("sessionStorage", memoryStorage());
  vi.stubGlobal("navigator", nav);
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    if (!online) throw new TypeError("offline");
    sent.push(...usageMetricSchema.parse(JSON.parse(init.body)).events);
    return { ok: true, status: 204 };
  });
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const names = () => sent.map((e) => e.event);
const noon = (day: string) => new Date(`${day}T12:00:00`);

describe("medição anônima no aparelho", () => {
  it("conta a primeira vez, uma abertura por dia e cada faixa de volta uma vez só", async () => {
    const { trackVisit } = await import("./usage");
    for (const day of ["2026-12-01", "2026-12-01", "2026-12-02", "2026-12-04", "2026-12-06", "2026-12-20"]) {
      trackVisit(noon(day));
      await settle();
    }
    expect(names()).toEqual(["new", "day", "day", "back.d1", "day", "back.week", "day", "day", "back.month"]);
    // As voltas são somadas no dia em que o aparelho chegou
    expect(sent.filter((e) => e.event.startsWith("back")).map((e) => e.day)).toEqual(["2026-12-01", "2026-12-01", "2026-12-01"]);
  });

  it("quem já jogava antes da medição não vira novato", async () => {
    localStorage.setItem("cunoku_language", "pt");
    const { trackVisit, trackMatch } = await import("./usage");
    trackVisit(noon("2026-12-01"));
    trackMatch({ state: table(), playerId: "me", matchId: "me", isOffline: true, tutorial: false });
    await settle();
    expect(names()).toEqual(["day", "start.bots"]);
  });

  it("partida conta começo e fim uma vez, mesmo recarregando; a revanche é outra", async () => {
    const { trackVisit, trackMatch } = await import("./usage");
    const play = (patch: Partial<GameState>) => trackMatch({ state: table(patch), playerId: "me", matchId: "SALA", isOffline: false, tutorial: false });
    trackVisit();
    play({ turnPhase: "waiting" });
    play({});
    play({ round: 3 });
    play({ round: 9, winnerId: "me" });
    play({ round: 9, winnerId: "me" });
    play({});
    play({ winnerId: "bot" });
    await settle();
    expect(names()).toEqual([
      "new", "day", "start.online", "match.start", "end.online", "match.done", "online.done", "start.online", "end.online", "match.second",
    ]);
  });

  it("online, só um jogador da mesa conta a partida; o tutorial é contado à parte", async () => {
    const { trackVisit, trackMatch } = await import("./usage");
    trackVisit();
    trackMatch({ state: table({ players: [player("a"), player("me")] }), playerId: "me", matchId: "SALA", isOffline: false, tutorial: false });
    trackMatch({ state: table(), playerId: "me", matchId: "tut", isOffline: true, tutorial: true });
    await settle();
    expect(names()).toEqual(["new", "day", "match.start", "tutorial.start"]);
  });

  it("sem internet guarda e manda depois; não manda nada que identifique", async () => {
    online = false;
    const { trackVisit } = await import("./usage");
    trackVisit(noon("2026-12-01"));
    await settle();
    expect(sent).toEqual([]);
    online = true;
    trackVisit(noon("2026-12-02"));
    await settle();
    expect(names()).toEqual(["new", "day", "day", "back.d1"]);
    expect(new Set(sent.flatMap((e) => Object.keys(e)))).toEqual(new Set(["event", "day"]));
  });

  it("recarregar a página antes da resposta não manda o mesmo passo de novo", async () => {
    const bodies: string[] = [];
    vi.stubGlobal("fetch", (_url: string, init: { body: string }) => {
      bodies.push(init.body);
      return new Promise(() => undefined);
    });
    (await import("./usage")).trackVisit(noon("2026-12-01"));
    vi.resetModules();
    (await import("./usage")).trackVisit(noon("2026-12-01"));
    await settle();
    expect(bodies).toHaveLength(1);
  });

  it("respeita quem pede para não ser medido e ignora robôs de busca", async () => {
    const { trackVisit } = await import("./usage");
    for (const extra of [{ globalPrivacyControl: true }, { doNotTrack: "1" }, { userAgent: "Googlebot/2.1 (+http://www.google.com/bot.html)" }]) {
      vi.stubGlobal("navigator", { ...nav, ...extra });
      trackVisit();
    }
    await settle();
    expect(sent).toEqual([]);
    expect(localStorage.getItem("cunoku_usage")).toBeNull();
  });
});
