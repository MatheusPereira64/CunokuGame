import { describe, expect, it } from "vitest";
import { EMOTES, phraseSignal, QUICK_PHRASES, WIND_EFFECT_ID } from "@shared/emotes";
import { reactionSound } from "./gameCues";

describe("som das reações", () => {
  it("toda reação e toda frase têm som; o efeito do Vento não", () => {
    for (const { id } of EMOTES) expect(reactionSound(id)).toBeTruthy();
    for (const phrase of QUICK_PHRASES) expect(reactionSound(phraseSignal(phrase))).toBe("phrase");
    expect(reactionSound(WIND_EFFECT_ID)).toBeNull();
    expect([reactionSound("laugh"), reactionSound("sad"), reactionSound("angry")]).toEqual(["happy", "sad", "strong"]);
  });
});
