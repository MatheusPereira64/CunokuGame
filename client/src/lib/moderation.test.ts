import { describe, expect, it } from "vitest";
import type { GameState } from "@shared/schema";
import { featureTranslations } from "@/contexts/i18n-features";
import { REPORT_REASONS } from "@shared/reportReasons";
import { maskBlocked } from "./moderation";

const state = {
  players: [
    { id: "p1", name: "Ana" },
    { id: "p2", name: "Bia (x)" },
    { id: "p3", name: "Caio" },
  ],
  logs: ["Bia (x) comprou uma carta do baralho", "Ana usou a Rainha em Bia (x)", "Anabela não é Ana"],
} as unknown as GameState;

describe("nome de quem foi bloqueado", () => {
  it("some da mesa e do registro, sem mexer nos outros nem no estado original", () => {
    const masked = maskBlocked(state, new Set(["p2"]), "Bloqueado")!;
    expect(masked.players.map((p) => p.name)).toEqual(["Ana", "Bloqueado", "Caio"]);
    expect(masked.logs).toEqual(["Bloqueado comprou uma carta do baralho", "Ana usou a Rainha em Bloqueado", "Anabela não é Ana"]);
    expect(state.players[1]!.name).toBe("Bia (x)");
  });

  it("numera quando há mais de um e devolve o mesmo estado quando não há nenhum", () => {
    expect(maskBlocked(state, new Set(["p2", "p3"]), "Bloqueado")!.players.map((p) => p.name)).toEqual(["Ana", "Bloqueado", "Bloqueado 2"]);
    expect(maskBlocked(state, new Set(["fora"]), "Bloqueado")).toBe(state);
  });
});

it("os textos de denúncia e suporte existem nos três idiomas", () => {
  const keys = (lang: "pt" | "es" | "en") => Object.keys(featureTranslations[lang]).filter((k) => /^(moderation|support|admin)\./.test(k));
  for (const reason of REPORT_REASONS) expect(keys("pt")).toContain(`moderation.reason.${reason}`);
  expect(keys("es")).toEqual(keys("pt"));
  expect(keys("en")).toEqual(keys("pt"));
});
