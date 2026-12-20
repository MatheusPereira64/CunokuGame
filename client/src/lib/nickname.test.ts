import { beforeEach, describe, expect, it, vi } from "vitest";
import { nameOrNickname, suggestedNickname } from "./nickname";
import { loadProfile } from "./playerProfile";
import { INVITE_MIN_GAMES, INVITE_SNOOZE_MS, readyForInvite, snoozeInvite } from "./webRelease";

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});

describe("apelido sugerido", () => {
  it("é o mesmo durante a visita e só traduz o bicho ao trocar o idioma", () => {
    expect(suggestedNickname("pt")).toMatch(/^\S+ \d{2}$/);
    expect(suggestedNickname("pt")).toBe(suggestedNickname("pt"));
    expect(suggestedNickname("en").split(" ")[1]).toBe(suggestedNickname("pt").split(" ")[1]);
  });

  it("nome digitado vale mais e o perfil não é mexido", () => {
    expect(nameOrNickname("  Ana ", "pt")).toBe("Ana");
    expect(loadProfile().displayName).toBe("");
  });

  it("sem nome, usa o apelido e guarda no perfil", () => {
    expect(nameOrNickname("   ", "es")).toBe(suggestedNickname("es"));
    expect(loadProfile().displayName).toBe(suggestedNickname("es"));
  });
});

describe("convite do app", () => {
  it("só depois da primeira partida terminada e respeitando o 'agora não'", () => {
    const now = 1_800_000_000_000;
    expect(readyForInvite(INVITE_MIN_GAMES - 1, now)).toBe(false);
    expect(readyForInvite(INVITE_MIN_GAMES, now)).toBe(true);
    snoozeInvite(now);
    expect(readyForInvite(INVITE_MIN_GAMES, now + INVITE_SNOOZE_MS - 1)).toBe(false);
    expect(readyForInvite(INVITE_MIN_GAMES, now + INVITE_SNOOZE_MS)).toBe(true);
  });
});
