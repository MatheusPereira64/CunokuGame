import { describe, expect, it } from "vitest";
import { cardLabel, drewFromQueen, parseActionLog, seatTextKey, soundsOf, targetsViewer } from "./actionFeed";

const players = [
  { id: "me", name: "Ana" },
  { id: "p2", name: "Ana Paula" },
  { id: "b1", name: "Kenji" },
];

describe("avisos da mesa a partir do log", () => {
  it("reconhece compras, descartes e trocas", () => {
    expect(parseActionLog("Kenji comprou uma carta do baralho", players)).toMatchObject({ actorId: "b1", kind: "draw_deck" });
    expect(parseActionLog("Kenji comprou a carta 7 de hearts da pilha de descarte", players)).toMatchObject({
      kind: "draw_discard",
      vars: { card: "7♥" },
    });
    expect(parseActionLog("Kenji descartou a carta Q de spades", players)).toMatchObject({ kind: "discard", vars: { card: "Q♠" } });
    expect(parseActionLog("Kenji substituiu a carta 2 da mão", players)).toMatchObject({ kind: "replace" });
  });

  it("cada poder tem o seu som, e o alerta toca só para quem foi atingido", () => {
    const sounds = (line: string, viewerId = "me") => soundsOf(parseActionLog(line, players)!, viewerId);
    expect(sounds("Kenji selou uma carta de Ana")).toEqual({ power: "seal", alert: true });
    expect(sounds("Kenji selou uma carta de Ana", "p2")).toEqual({ power: "seal", alert: false });
    expect(sounds("Kenji usou o Vento nas cartas de Ana Paula")).toEqual({ power: "wind", alert: false });
    expect(sounds("Kenji usou o Rei para ver as cartas de Ana")).toEqual({ power: "king", alert: true });
    expect(sounds("Kenji usou o Coringa para ver as cartas de todos")).toEqual({ power: "joker", alert: false });
    expect(sounds("Kenji usou a Rainha em Ana")).toEqual({ power: "queen", alert: true });
    // Espiar e trocar não têm som de poder, mas avisam o dono da carta
    expect(sounds("Kenji usou habilidade para ver uma carta de Ana")).toEqual({ power: null, alert: true });
    // Mexer nas próprias cartas não é alerta; compra e descarte ficam com os sons de carta
    expect(sounds("Ana selou uma carta de Ana")).toEqual({ power: "seal", alert: false });
    expect(sounds("Kenji comprou uma carta do baralho")).toEqual({ power: null, alert: false });
  });

  it("separa as cartas da Rainha das cartas da punição", () => {
    const queen = "Kenji usou a Rainha em Ana";
    const wrong = "Ana tentou descartar carta errada! Compra 2 cartas.";
    expect(drewFromQueen([queen], players, "me")).toBe(true);
    // Um bot pode jogar logo depois, antes de a animação começar
    expect(drewFromQueen([wrong, queen, "Kenji comprou uma carta do baralho"], players, "me")).toBe(true);
    expect(drewFromQueen([queen, wrong], players, "me")).toBe(false);
    expect(drewFromQueen([wrong], players, "me")).toBe(false);
    expect(drewFromQueen(["Kenji usou a Rainha em Ana Paula"], players, "me")).toBe(false);
  });

  it("usa o nome mais longo do jogador", () => {
    expect(parseActionLog("Ana Paula comprou uma carta do baralho", players)?.actorId).toBe("p2");
  });

  it("habilidades apontam o alvo e avisam quem foi atingido", () => {
    const peek = parseActionLog("Kenji usou habilidade para ver uma carta de Ana", players)!;
    expect(peek).toMatchObject({ kind: "peek", targetIds: ["me"] });
    expect(targetsViewer(peek, "me")).toBe(true);
    expect(seatTextKey(peek, "me")).toBe("feed.peek.you");
    expect(seatTextKey(peek, "p2")).toBe("feed.peek");

    const swap = parseActionLog("Kenji trocou a carta 1 de Ana Paula com a carta 3 de Ana", players)!;
    expect(swap.targetIds).toEqual(["p2", "me"]);
    expect(targetsViewer(swap, "me")).toBe(true);

    const wind = parseActionLog("Ana usou o Vento nas cartas de Kenji", players)!;
    expect(targetsViewer(wind, "me")).toBe(false);
    expect(targetsViewer(wind, "b1")).toBe(true);
  });

  it("penalidades e linhas desconhecidas", () => {
    expect(parseActionLog("Kenji tentou descartar carta errada! Compra 2 cartas.", players)?.kind).toBe("penalty_draw");
    expect(parseActionLog("Kenji tentou descartar carta errada! Perde a vez (tem 8 cartas).", players)?.kind).toBe("penalty_skip");
    expect(parseActionLog("Baralho reciclado e embaralhado", players)).toBeNull();
    expect(parseActionLog("Kenji declarou CUNOKU! Faltam 2 rodadas.", players)).toBeNull();
  });

  it("formata cartas", () => {
    expect(cardLabel("10", "diamonds")).toBe("10♦");
    expect(cardLabel("Joker", "spades")).toBe("🃏");
  });
});
