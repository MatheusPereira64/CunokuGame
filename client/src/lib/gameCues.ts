import { WIND_EFFECT_ID, type EmoteId } from "@shared/emotes";
import type { ArcadeSound } from "@/utils/arcadeSounds";

type Mood = Extract<ArcadeSound, "happy" | "sad" | "strong" | "phrase">;

/** Som de cada reação. As de quem está pensando ou surpreso usam o das frases, que é neutro. */
const EMOTE_MOOD: Record<EmoteId, Mood> = {
  thumbs: "happy", clap: "happy", laugh: "happy", smirk: "happy", party: "happy", crown: "happy", grad: "happy",
  rocket: "happy", medal: "happy", trophy: "happy", snowman: "happy", clown: "happy",
  sad: "sad", hot: "sad", woozy: "sad",
  angry: "strong", fire: "strong", ninja: "strong", dragon: "strong",
  wow: "phrase", think: "phrase", monocle: "phrase",
};

/** O efeito do Vento usa o mesmo balão, mas já tem o som do poder. */
export function reactionSound(signal: string): Mood | null {
  if (signal === WIND_EFFECT_ID) return null;
  return EMOTE_MOOD[signal as EmoteId] ?? "phrase";
}
