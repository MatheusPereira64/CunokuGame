import { describe, expect, it } from "vitest";
import { BOT_ROSTER } from "./botRoster";
import { allowedName, isOffensiveName } from "./nameFilter";

describe("isOffensiveName", () => {
  it.each([
    "caralho", "CARALHO", "Seu Caralho", "caraaalho", "c4r4lh0", "ca.ra.lho", "filho da puta", "FilhoDaPuta",
    "puta", "Puta123", "p u t a", "f.d.p", "FDP", "viado", "v14d0", "cu", "arrombado", "porra", "p0rr4",
    "mierda", "hijo de puta", "pendejo", "fuck you", "FuckYou", "f_u_c_k", "sh1t", "nigger", "n1gg3r", "b!tch",
    "Hitler", "Heil Hitler", "nazi", "estuprador", "pedófilo", "retardado",
  ])("barra %s", (name) => {
    expect(isOffensiveName(name)).toBe(true);
  });

  it.each([
    "Cunoku", "Matheus", "Disputa", "Reputação", "Computador", "Enviado", "Desviado", "Cuca", "Cuscuz", "Fagner",
    "Nazaré", "Nazira", "Analista", "Ana Luiza", "Scunthorpe", "Therapist", "Picasso", "Rolando", "Dickens", "Cocktail",
    "Porto Alegre", "Pollyanna", "Apolla", "Assis", "Sussex", "Raposa 42", "Dragão 88", "Búho 17", "Tartaruga 10",
    "João", "José", "Conan", "Shitake", "Peacock", "Veracruz", "Follow", "Retardatário", "日本", "Иван", "", "   ", "123",
  ])("deixa passar %s", (name) => {
    expect(isOffensiveName(name)).toBe(false);
  });

  it("não barra nenhum bot do elenco", () => {
    expect(BOT_ROSTER.filter((b) => isOffensiveName(b.name)).map((b) => b.name)).toEqual([]);
  });
});

describe("allowedName", () => {
  it("devolve o nome limpo e vazio quando é ofensivo ou não veio", () => {
    expect(allowedName("  Ana  ")).toBe("Ana");
    expect(allowedName("puta")).toBe("");
    expect(allowedName(undefined)).toBe("");
    expect(allowedName("x".repeat(60))).toHaveLength(24);
  });
});
