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
