import { describe, expect, it } from "vitest";
import { BOT_ROSTER, botPool, botProfileOf, pickBotProfiles, specialBotOf } from "./botRoster";

/** Sorteio previsível para o teste. */
function seeded(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}

const JULY = new Date(2026, 6, 15);
const DECEMBER = new Date(2026, 11, 15);

describe("elenco de bots", () => {
  it("cada bot tem id único e um ícone de perfil", () => {
    expect(new Set(BOT_ROSTER.map((b) => b.id)).size).toBe(BOT_ROSTER.length);
    expect(BOT_ROSTER.every((b) => b.name && b.iconId && b.accent)).toBe(true);
  });

  it("raros só a partir do médio; épicos e lendários só no difícil", () => {
    expect(botPool("easy", JULY).every((b) => b.rarity === "common")).toBe(true);
    expect(botPool("medium", JULY).some((b) => b.rarity === "rare")).toBe(true);
    expect(botPool("medium", JULY).some((b) => b.rarity === "epic" || b.rarity === "legendary")).toBe(false);
    expect(botPool("hard", JULY).some((b) => b.rarity === "legendary")).toBe(true);
  });

  it("sorteia bots diferentes e nunca fora da dificuldade", () => {
    const random = seeded(7);
    for (let i = 0; i < 200; i++) {
      const bots = pickBotProfiles(4, "easy", random, JULY);
      expect(bots).toHaveLength(4);
      expect(new Set(bots.map((b) => b.id)).size).toBe(4);
      expect(bots.every((b) => b.rarity === "common")).toBe(true);
    }
  });

  it("no difícil os lendários saem bem menos que os comuns", () => {
    const random = seeded(42);
    const count = { common: 0, rare: 0, epic: 0, legendary: 0, seasonal: 0 };
    for (let i = 0; i < 3000; i++) count[pickBotProfiles(1, "hard", random, JULY)[0].rarity]++;
    expect(count.legendary).toBeGreaterThan(0);
    expect(count.legendary).toBeLessThan(count.epic);
    expect(count.epic).toBeLessThan(count.rare);
    expect(count.rare).toBeLessThan(count.common);
  });

  it("pede mais bots que o elenco: devolve só os que existem", () => {
    expect(pickBotProfiles(99, "easy", undefined, JULY)).toHaveLength(botPool("easy", JULY).length);
  });

  it("o bot de Natal só entra em dezembro, em qualquer dificuldade", () => {
    for (const level of ["easy", "medium", "hard"] as const) {
      expect(botPool(level, DECEMBER).some((b) => b.id === "floco")).toBe(true);
      expect(botPool(level, JULY).some((b) => b.id === "floco")).toBe(false);
      expect(botPool(level, new Date(2027, 0, 1)).some((b) => b.id === "floco")).toBe(false);
    }
    const random = seeded(3);
    let seen = 0;
    for (let i = 0; i < 1000; i++) if (pickBotProfiles(3, "medium", random, DECEMBER).some((b) => b.id === "floco")) seen++;
    // Aparece bastante durante o evento, mas não em toda partida
    expect(seen).toBeGreaterThan(150);
    expect(seen).toBeLessThan(600);
  });

  it("acha o bot pelo jogador e o mais raro da mesa", () => {
    const players = [
      { isBot: false, botId: "zyx" },
      { isBot: true, botId: "mimi" },
      { isBot: true, botId: "kage" },
      { isBot: true, botId: "ronin" },
    ];
    expect(botProfileOf(players[0])).toBeUndefined();
    expect(botProfileOf(players[1])?.name).toBe("Mimi");
    expect(specialBotOf(players)?.id).toBe("ronin");
    expect(specialBotOf([{ isBot: true, botId: "mimi" }])).toBeUndefined();
  });
});
