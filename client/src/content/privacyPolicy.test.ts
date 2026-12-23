import { describe, expect, it } from "vitest";
import { featureTranslations } from "@/contexts/i18n-features";
import { RESET_CODE_MINUTES } from "@shared/accountService";
import { REPORT_RETENTION_DAYS } from "@shared/moderationService";
import { ROOM_RETENTION_DAYS } from "@shared/roomRetention";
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

  it("o prazo das mesas escrito no texto é o que o servidor usa", () => {
    const rows = { pt: "Mesas de partidas online", es: "Mesas de partidas online", en: "Online match tables" };
    for (const lang of ["pt", "es", "en"] as const) {
      const lines = PRIVACY_POLICY[lang].sections.flatMap((s) => s.body.flat());
      expect(lines.find((line) => line.startsWith(rows[lang]))).toMatch(new RegExp(`\\b${ROOM_RETENTION_DAYS} (dias|días|days)`));
    }
  });

  it("o prazo das denúncias escrito no texto é o que o servidor usa", () => {
    for (const lang of ["pt", "es", "en"] as const) {
      const lines = PRIVACY_POLICY[lang].sections.flatMap((s) => s.body.flat());
      expect(lines.find((line) => /^(Denúncias|Denuncias|Reports):/.test(line))).toMatch(new RegExp(`\\b${REPORT_RETENTION_DAYS} (dias|días|days)`));
    }
  });

  it("os textos de conta existem nos três idiomas", () => {
    const keys = (lang: "pt" | "es" | "en") => Object.keys(featureTranslations[lang]).filter((k) => /^(privacy|reset|deleteAccount)\./.test(k));
    expect(keys("pt").length).toBeGreaterThan(25);
    expect(keys("es")).toEqual(keys("pt"));
    expect(keys("en")).toEqual(keys("pt"));
  });
});
