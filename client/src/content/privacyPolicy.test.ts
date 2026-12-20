import { describe, expect, it } from "vitest";
import { featureTranslations } from "@/contexts/i18n-features";
import { RESET_CODE_MINUTES } from "@shared/accountService";
import { PRIVACY_POLICY } from "./privacyPolicy";

describe("política de privacidade", () => {
  it("diz a mesma coisa nos três idiomas: mesmas seções, parágrafos e itens", () => {
    const shape = (lang: "pt" | "es" | "en") =>
      PRIVACY_POLICY[lang].sections.map((s) => s.body.map((b) => (typeof b === "string" ? "texto" : b.length)));
    expect(shape("es")).toEqual(shape("pt"));
    expect(shape("en")).toEqual(shape("pt"));
  });

  it("o prazo do código escrito no texto é o que o servidor usa", () => {
    for (const lang of ["pt", "es", "en"] as const) {
      expect(JSON.stringify(PRIVACY_POLICY[lang])).toContain(`${RESET_CODE_MINUTES} minut`);
      expect(featureTranslations[lang]["reset.sent"]).toContain(`${RESET_CODE_MINUTES} minut`);
    }
  });

  it("os textos de conta existem nos três idiomas", () => {
    const keys = (lang: "pt" | "es" | "en") => Object.keys(featureTranslations[lang]).filter((k) => /^(privacy|reset|deleteAccount)\./.test(k));
    expect(keys("pt").length).toBeGreaterThan(25);
    expect(keys("es")).toEqual(keys("pt"));
    expect(keys("en")).toEqual(keys("pt"));
  });
});
