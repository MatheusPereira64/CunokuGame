/** Emotes pré-definidos da mesa — não existe chat livre. */
export const EMOTES = [
  { id: "thumbs", emoji: "👍" },
  { id: "clap", emoji: "👏" },
  { id: "laugh", emoji: "😂" },
  { id: "wow", emoji: "😮" },
  { id: "think", emoji: "🤔" },
  { id: "sad", emoji: "😢" },
  { id: "angry", emoji: "😡" },
  { id: "fire", emoji: "🔥" },
  { id: "hot", emoji: "🥵" },
  { id: "clown", emoji: "🤡" },
  { id: "smirk", emoji: "😏" },
  { id: "woozy", emoji: "🥴" },
  { id: "monocle", emoji: "🧐" },
  // Exclusivos: liberados por conquistas de jogada (shared/matchFeats.ts)
  { id: "party", emoji: "🥳" },
  { id: "ninja", emoji: "🥷" },
  { id: "crown", emoji: "👑" },
  { id: "grad", emoji: "🎓" },
  // Exclusivos dos desafios da semana
  { id: "rocket", emoji: "🚀" },
  { id: "medal", emoji: "🏅" },
  // Exclusivos do álbum de bots
  { id: "dragon", emoji: "🐉" },
  { id: "trophy", emoji: "🏆" },
  { id: "snowman", emoji: "⛄" },
] as const;

export type EmoteId = (typeof EMOTES)[number]["id"];

export const EMOTE_COOLDOWN_MS = 2000;

/** Jeito de cada emote se mexer no balão (classes em index.css). */
export const EMOTE_MOTION: Record<string, "bounce" | "wobble" | "pulse" | "shake" | "spin" | "drip"> = {
  thumbs: "bounce",
  clap: "pulse",
  laugh: "wobble",
  wow: "pulse",
  think: "wobble",
  sad: "drip",
  angry: "shake",
  fire: "pulse",
  hot: "drip",
  clown: "wobble",
  smirk: "bounce",
  woozy: "wobble",
  monocle: "bounce",
  party: "bounce",
  ninja: "shake",
  crown: "spin",
  grad: "bounce",
  rocket: "bounce",
  medal: "spin",
  dragon: "shake",
  trophy: "bounce",
  snowman: "wobble",
  wind_effect: "spin",
};

export function isEmoteId(value: unknown): value is EmoteId {
  return EMOTES.some((e) => e.id === value);
}

/** Efeito mostrado no balão do jogador atingido pelo Vento; não é um emote que se possa enviar. */
export const WIND_EFFECT_ID = "wind_effect";

export function getEmoteEmoji(id: string): string | undefined {
  if (id === WIND_EFFECT_ID) return "🌪️";
  return EMOTES.find((e) => e.id === id)?.emoji;
}

/**
 * Chat rápido: frases prontas, traduzidas em quem lê. Viajam pelo mesmo canal dos emotes
 * como `say_<id>`; quem tem uma versão antiga do jogo simplesmente não mostra a frase.
 */
export const QUICK_PHRASES = ["gg", "nice", "luck", "thanks", "oops", "close", "hurry", "sure", "mine", "hey"] as const;
export type QuickPhrase = (typeof QUICK_PHRASES)[number];
export type PhraseSignal = `say_${QuickPhrase}`;
/** Tudo o que um jogador pode mandar para a mesa: emote ou frase. */
export type TableSignal = EmoteId | PhraseSignal;

/** Momentos em que um bot do elenco tem fala só dele (hit = foi atingido, attack = atingiu alguém). */
export const BOT_LINE_KEYS = ["start", "win", "lose", "declare", "hit1", "hit2", "attack1", "attack2"] as const;
export type BotLineKey = (typeof BOT_LINE_KEYS)[number];
/** Fala própria de um bot: `bot_<id do elenco>_<momento>`. Só os bots mandam; de um jogador é recusada. */
export type BotLineSignal = `bot_${string}_${BotLineKey}`;
/** Tudo o que pode aparecer no balão de um bot. */
export type SpokenSignal = TableSignal | BotLineSignal;

export function botLineSignal(botId: string, key: BotLineKey): BotLineSignal {
  return `bot_${botId}_${key}`;
}

/** De qual bot e momento é a fala, ou undefined se o sinal não for uma. */
export function botLineOf(signal: string): { botId: string; key: BotLineKey } | undefined {
  const [, botId, key] = /^bot_([a-z0-9-]+)_([a-z0-9]+)$/.exec(signal) ?? [];
  return botId && (BOT_LINE_KEYS as readonly string[]).includes(key!) ? { botId, key: key as BotLineKey } : undefined;
}

export function phraseSignal(phrase: QuickPhrase): PhraseSignal {
  return `say_${phrase}`;
}

/** Frase de um sinal recebido, ou undefined se for emote. */
export function phraseOf(signal: string): QuickPhrase | undefined {
  if (!signal.startsWith("say_")) return undefined;
  const phrase = signal.slice(4);
  return (QUICK_PHRASES as readonly string[]).includes(phrase) ? (phrase as QuickPhrase) : undefined;
}

export function isTableSignal(value: unknown): value is TableSignal {
  return isEmoteId(value) || (typeof value === "string" && phraseOf(value) !== undefined);
}
