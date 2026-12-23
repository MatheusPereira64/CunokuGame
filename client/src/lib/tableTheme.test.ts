import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

const at = (iso: string) => vi.setSystemTime(new Date(`${iso}T12:00:00`));

describe("mesa de Natal", () => {
  let theme: typeof import("./tableTheme");

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.stubGlobal("localStorage", memory());
    vi.stubGlobal("window", new EventTarget());
    vi.resetModules();
    theme = await import("./tableTheme");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("existe de 22 a 31 de dezembro, em qualquer ano", () => {
    for (const year of [2026, 2027, 2035]) {
      expect(theme.isInSeason("natal", new Date(year, 11, 21, 23, 59, 59))).toBe(false);
      expect(theme.isInSeason("natal", new Date(year, 11, 22, 0, 0, 0))).toBe(true);
      expect(theme.isInSeason("natal", new Date(year, 11, 31, 23, 59, 59))).toBe(true);
      expect(theme.isInSeason("natal", new Date(year + 1, 0, 1, 0, 0, 0))).toBe(false);
      expect(theme.isInSeason("natal", new Date(year, 5, 25))).toBe(false);
    }
    expect(theme.isInSeason("tatami", new Date(2026, 5, 25))).toBe(true);
  });

  it("quando o evento acaba, volta a mesa de antes, mesmo com o jogo aberto", () => {
    at("2026-12-23");
    theme.saveTableTheme({ back: "sakura", mat: "night" });
    theme.applyChristmasTable();
    expect(theme.loadTableTheme()).toEqual({ back: "natal", mat: "natal", snow: true });
    // Mexer na neve durante o evento não apaga a escolha antiga
    theme.saveTableTheme({ snow: false });
    expect(theme.loadTableTheme().snow).toBe(false);
    at("2027-01-01");
    expect(theme.loadTableTheme()).toMatchObject({ back: "sakura", mat: "night" });
    // No Natal seguinte ela volta sozinha para quem a deixou escolhida
    at("2027-12-22");
    expect(theme.loadTableTheme()).toMatchObject({ back: "natal", mat: "natal" });
  });

  it("aceita o tema salvo por versões antigas", () => {
    at("2026-12-23");
    localStorage.setItem("cunoku_table_theme", JSON.stringify({ back: "shippo", mat: "urushi" }));
    expect(theme.loadTableTheme()).toEqual({ back: "shippo", mat: "urushi", snow: true });
  });

  it("o convite aparece só na época, uma vez por ano e para quem não está usando", () => {
    at("2026-12-21");
    expect(theme.shouldOfferChristmas()).toBe(false);
    at("2026-12-22");
    expect(theme.shouldOfferChristmas()).toBe(true);
    theme.closeChristmasOffer();
    expect(theme.shouldOfferChristmas()).toBe(false);
    at("2027-12-22");
    expect(theme.shouldOfferChristmas()).toBe(true);
    theme.applyChristmasTable();
    expect(theme.shouldOfferChristmas()).toBe(false);
  });
});
