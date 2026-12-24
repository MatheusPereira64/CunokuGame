import type { Player } from "./schema";
import { randomFloat } from "./secureRandom";

export type BotLevel = "easy" | "medium" | "hard";
export type BotRarity = "common" | "rare" | "epic" | "legendary" | "seasonal";

/** Bot com nome e rosto próprios: o ícone é um dos ícones de perfil do jogo. */
export type BotProfile = {
  id: string;
  name: string;
  iconId: string;
  accent: string;
  rarity: BotRarity;
  /** Bot de evento: só aparece neste mês (0 = janeiro), em qualquer dificuldade */
  month?: number;
};

/**
 * Elenco de bots. Os comuns aparecem em qualquer dificuldade; os raros a partir do médio;
 * épicos e lendários só no difícil, e bem menos vezes.
 */
export const BOT_ROSTER: readonly BotProfile[] = [
  { id: "mimi", name: "Mimi", iconId: "cat", accent: "amber", rarity: "common" },
  { id: "bambu", name: "Bambu", iconId: "panda", accent: "emerald", rarity: "common" },
  { id: "tico", name: "Tico", iconId: "monkey", accent: "brown", rarity: "common" },
  { id: "rubi", name: "Rubi", iconId: "fox", accent: "red", rarity: "common" },
  { id: "dakota", name: "Dakota", iconId: "cowboy", accent: "brown", rarity: "common" },
  { id: "nimbus", name: "Nimbus", iconId: "pilot", accent: "blue", rarity: "common" },
  { id: "coral", name: "Coral", iconId: "diver", accent: "blue", rarity: "common" },
  { id: "bingo", name: "Bingo", iconId: "jester", accent: "red", rarity: "common" },
  { id: "kage", name: "Kage", iconId: "ninja", accent: "slate", rarity: "rare" },
  { id: "capitao-rum", name: "Capitão Rum", iconId: "pirate", accent: "red", rarity: "rare" },
  { id: "lupa", name: "Inspetor Lupa", iconId: "detective", accent: "brown", rarity: "rare" },
  { id: "nevoa", name: "Madame Névoa", iconId: "witch", accent: "indigo", rarity: "rare" },
  { id: "cometa", name: "Cometa", iconId: "astronaut", accent: "indigo", rarity: "rare" },
  { id: "ronin", name: "Ronin", iconId: "samurai", accent: "slate", rarity: "epic" },
  { id: "conde-coringa", name: "Conde Coringa", iconId: "vampire", accent: "red", rarity: "epic" },
  { id: "arcano", name: "Mestre Arcano", iconId: "wizard", accent: "indigo", rarity: "epic" },
  { id: "k0", name: "Unidade K-0", iconId: "cyborg", accent: "slate", rarity: "epic" },
  { id: "rei-dragao", name: "Rei Dragão", iconId: "dragon", accent: "amber", rarity: "legendary" },
  { id: "rainha", name: "A Rainha", iconId: "crown", accent: "amber", rarity: "legendary" },
  { id: "zyx", name: "Zyx", iconId: "alien", accent: "emerald", rarity: "legendary" },
  { id: "imperador", name: "Imperador Han", iconId: "emperor", accent: "red", rarity: "legendary" },
  // Evento de Natal: só em dezembro
  { id: "floco", name: "Floco", iconId: "snowman", accent: "blue", rarity: "seasonal", month: 11 },
];

/** Peso de cada bot no sorteio, pela raridade. */
export const RARITY_WEIGHT: Record<BotRarity, number> = { common: 60, rare: 25, epic: 10, legendary: 4, seasonal: 70 };

const LEVEL_ORDER: Record<BotLevel, number> = { easy: 0, medium: 1, hard: 2 };
const RARITY_MIN_LEVEL: Record<BotRarity, BotLevel> = { common: "easy", rare: "medium", epic: "hard", legendary: "hard", seasonal: "easy" };

/** Está na época do bot? Os que não são de evento aparecem o ano todo. */
export function isBotInSeason(bot: Pick<BotProfile, "month">, now = new Date()): boolean {
  return bot.month === undefined || bot.month === now.getMonth();
}

/** Bots que podem aparecer numa dificuldade, na data de hoje. */
export function botPool(level: BotLevel, now = new Date()): BotProfile[] {
  return BOT_ROSTER.filter((bot) => isBotInSeason(bot, now) && LEVEL_ORDER[level] >= LEVEL_ORDER[RARITY_MIN_LEVEL[bot.rarity]]);
}

/** Sorteia bots diferentes entre si, com os raros saindo menos. */
export function pickBotProfiles(count: number, level: BotLevel, random: () => number = randomFloat, now = new Date()): BotProfile[] {
  const pool = botPool(level, now);
  const picked: BotProfile[] = [];
  while (picked.length < count && pool.length > 0) {
    const total = pool.reduce((sum, bot) => sum + RARITY_WEIGHT[bot.rarity], 0);
    let roll = random() * total;
    let index = pool.findIndex((bot) => (roll -= RARITY_WEIGHT[bot.rarity]) < 0);
    if (index < 0) index = pool.length - 1;
    picked.push(pool.splice(index, 1)[0]);
  }
  return picked;
}

/** Campos do jogador que identificam o bot na mesa (nome, rosto e de qual elenco veio). */
export function botPlayerFields(profile: BotProfile): Pick<Player, "name" | "iconId" | "accent" | "botId"> {
  return { name: profile.name, iconId: profile.iconId, accent: profile.accent, botId: profile.id };
}

export function botProfileOf(player: Pick<Player, "isBot" | "botId">): BotProfile | undefined {
  if (!player.isBot || !player.botId) return undefined;
  return BOT_ROSTER.find((bot) => bot.id === player.botId);
}

/** Bots raros, épicos, lendários e de evento ganham destaque na mesa. */
export function isSpecialRarity(rarity: BotRarity): boolean {
  return rarity !== "common";
}

const RARITY_ORDER: readonly BotRarity[] = ["common", "rare", "seasonal", "epic", "legendary"];

/** O bot mais raro da mesa, se houver algum raro, épico ou lendário (para o aviso de entrada). */
export function specialBotOf(players: readonly Pick<Player, "isBot" | "botId">[] | undefined): BotProfile | undefined {
  let best: BotProfile | undefined;
  for (const player of players ?? []) {
    const bot = botProfileOf(player);
    if (bot && isSpecialRarity(bot.rarity) && (!best || RARITY_ORDER.indexOf(bot.rarity) > RARITY_ORDER.indexOf(best.rarity))) best = bot;
  }
  return best;
}
