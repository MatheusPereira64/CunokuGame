import { describe, expect, it } from "vitest";
import { BOT_ROSTER } from "@shared/botRoster";
import { EMOTES } from "@shared/emotes";
import { FEAT_IDS, FEAT_REWARDS } from "@shared/matchFeats";
import { featureTranslations } from "@/contexts/i18n-features";
import { getProfileIcon, PROFILE_ICONS, type ProfileIconId } from "./playerProfile";
import { CARD_BACKS, TABLE_MATS } from "./tableTheme";

describe("textos e prêmios dos bots", () => {
  it("todo bot tem descrição, raridade e dica nos três idiomas", () => {
    for (const lang of ["pt", "es", "en"] as const) {
      const texts = featureTranslations[lang];
      for (const bot of BOT_ROSTER) {
        for (const key of [`bots.about.${bot.id}`, `bots.rarity.${bot.rarity}`, `album.where.${bot.rarity}`, `album.group.${bot.rarity}`]) {
          expect(texts[key], `${lang} ${key}`).toBeTruthy();
        }
      }
      for (const feat of ["legend_slayer", "full_album", "snow_day"]) expect(texts[`feats.${feat}.title`] && texts[`feats.${feat}.desc`], `${lang} ${feat}`).toBeTruthy();
    }
  });

  it("todo prêmio de conquista existe no jogo", () => {
    for (const reward of FEAT_IDS.flatMap((id) => FEAT_REWARDS[id])) {
      const pool: readonly string[] = { back: CARD_BACKS, mat: TABLE_MATS, emote: EMOTES.map((e) => e.id) }[reward.type];
      expect(pool, `${reward.type} ${reward.id}`).toContain(reward.id);
    }
  });

  it("o boneco de neve é rosto só de bot: existe na mesa, mas não na escolha do perfil", () => {
    expect(PROFILE_ICONS.some((i) => (i.id as string) === "snowman")).toBe(false);
    expect(getProfileIcon("snowman" as ProfileIconId)).not.toBe(getProfileIcon("spade"));
  });
});
