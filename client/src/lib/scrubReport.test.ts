import { describe, expect, it } from "vitest";
import { scrubDeep, scrubUrl } from "./scrubReport";

describe("relatório de erros sem dados da sala", () => {
  it("tira o código da sala e o id do jogador dos endereços", () => {
    expect(scrubUrl("https://x.dev/game/WXYZ?player=p1&mode=offline")).toBe("https://x.dev/game/:code?player=:hidden&mode=offline");
    expect(scrubUrl("/api/rooms/WXYZ")).toBe("/api/rooms/:code");
    expect(scrubUrl("/join/WXYZ#a")).toBe("/join/:code#a");
    expect(scrubUrl("/p/fulano")).toBe("/p/:code");
    expect(scrubUrl("/api/matchmaking/abc-123")).toBe("/api/matchmaking/:code");
  });

  it("não mexe no resto", () => {
    for (const url of ["https://x.dev/", "/estatisticas?days=30", "/assets/index-abc.js", "/api/rank/top?limit=20"]) expect(scrubUrl(url)).toBe(url);
  });

  it("limpa o histórico de navegação inteiro", () => {
    const event = {
      request: { url: "https://x.dev/game/WXYZ?player=p1", headers: { Referer: "https://x.dev/join/WXYZ" } },
      breadcrumbs: [{ timestamp: 1, data: { from: "/game/ABCD", to: "/game/WXYZ?player=p1" } }],
      exception: { values: [{ value: "falhou em /api/rooms/WXYZ", handled: false, extra: null }] },
    };
    const clean = scrubDeep(event);
    expect(JSON.stringify(clean)).not.toMatch(/WXYZ|ABCD|p1/);
    expect(clean.breadcrumbs[0]!.timestamp).toBe(1);
    expect(clean.exception.values[0]!.handled).toBe(false);
  });
});
