import { describe, expect, it } from "vitest";
import type { Card, GameState, Player } from "./schema";
import { decideBotFinish, decideBotTurn, estimatedHandScore, UNKNOWN_CARD_ESTIMATE } from "./botBrain";
import { rememberAbilityReveal, seenCardsOf } from "./botMemory";
import { applyWind } from "./cardPowers";
import { filterGameStateForPlayer } from "./gameFilter";

function card(rank: Card["rank"], value: number, id: string): Card {
  return { id, suit: "spades", rank, value, isFaceUp: false };
}

function player(id: string, values: number[], known: number[]): Player {
  return {
    id,
    name: id,
    isBot: true,
    isConnected: true,
    hand: values.map((v, i) => card(v === 0 ? "K" : "5", v, `${id}-${i}`)),
    score: 0,
    knownCards: Object.fromEntries(known.map((i) => [String(i), true])),
  };
}

function state(bot: Player, patch: Partial<GameState> = {}, others: Player[] = [player("rival", [9, 9, 9, 9], [])]): GameState {
  return {
    deck: [],
    discardPile: [],
    players: [bot, ...others],
    currentPlayerIndex: 0,
    turnPhase: "draw",
    drawnCard: null,
    drawnFromDiscard: false,
    round: 6,
    winnerId: null,
    logs: [],
    ...patch,
  };
}

/** Repete a decisão (que tem sorteio) e conta quantas vezes o bot declarou. */
function declares(s: GameState, difficulty: "easy" | "medium" | "hard", tries = 200) {
  let count = 0;
  for (let i = 0; i < tries; i++) if (decideBotFinish(s, 0, difficulty)) count++;
  return count;
}

describe("estimatedHandScore", () => {
  it("usa o valor das cartas conhecidas e a média nas desconhecidas", () => {
    const bot = player("bot", [0, 1, 9, 9], [0, 1]);
    expect(estimatedHandScore(state(bot), 0)).toBe(0 + 1 + 2 * UNKNOWN_CARD_ESTIMATE);
  });

  it("não espia as cartas que o bot nunca viu", () => {
    const low = player("bot", [0, 0, 0, 0], [0]);
    const high = player("bot", [0, 10, 10, 10], [0]);
    expect(estimatedHandScore(state(low), 0)).toBe(estimatedHandScore(state(high), 0));
  });
});

describe("decideBotFinish", () => {
  const perfect = player("bot", [0, 0, 0, -1], [0, 1, 2, 3]);

  it("nunca declara antes da rodada 5, em nenhuma dificuldade", () => {
    for (const d of ["easy", "medium", "hard"] as const) {
      expect(declares(state(perfect, { round: 4 }), d)).toBe(0);
    }
  });

  it("não declara depois de alguém já ter declarado nem fora da hora de comprar", () => {
    expect(declares(state(perfect, { isFinalRound: true }), "hard")).toBe(0);
    expect(declares(state(perfect, { turnPhase: "action" }), "hard")).toBe(0);
  });

  it("difícil sempre declara quando sabe que tem 0 pontos ou menos", () => {
    expect(declares(state(perfect), "hard")).toBe(200);
  });

  it("com cartas desconhecidas a estimativa sobe e o bot não arrisca", () => {
    // Na verdade a mão vale 0, mas o bot só conhece uma carta: estima 15
    const blind = player("bot", [0, 0, 0, 0], [0]);
    for (const d of ["easy", "medium", "hard"] as const) {
      expect(declares(state(blind), d)).toBe(0);
    }
  });

  // Oponente com 2 cartas: quase sem vantagem, vale só o limite de pontos de cada dificuldade
  const shortRival = [player("rival", [9, 9], [])];

  it("cada dificuldade tem um limite de pontos", () => {
    const seven = player("bot", [2, 2, 2, 1], [0, 1, 2, 3]);
    expect(declares(state(seven, {}, shortRival), "easy")).toBeGreaterThan(0);
    expect(declares(state(seven, {}, shortRival), "medium")).toBeGreaterThan(0);
    expect(declares(state(seven, {}, shortRival), "hard")).toBe(0);
    const nine = player("bot", [3, 3, 2, 1], [0, 1, 2, 3]);
    expect(declares(state(nine, {}, shortRival), "easy")).toBeGreaterThan(0);
    expect(declares(state(nine, {}, shortRival), "medium")).toBe(0);
  });

  it("declara quando acha que está bem à frente do oponente", () => {
    // Estima 8 pontos; o oponente tem 4 cartas que nunca viu (estimadas em 16)
    const eight = player("bot", [2, 2, 2, 2], [0, 1, 2, 3]);
    expect(declares(state(eight, {}, shortRival), "hard")).toBe(0);
    expect(declares(state(eight), "hard")).toBeGreaterThan(80); // cerca de 60% das vezes
  });

  it("nas rodadas longas o bot fica mais disposto a encerrar", () => {
    const eight = player("bot", [2, 2, 2, 2], [0, 1, 2, 3]);
    expect(declares(state(eight, { round: 6 }, shortRival), "medium")).toBe(0);
    expect(declares(state(eight, { round: 10 }, shortRival), "medium")).toBeGreaterThan(0);
  });
});

describe("memória do bot", () => {
  it("médio troca uma carta desconhecida quando compra uma carta baixa", async () => {
    const { decideBotTurn } = await import("./botBrain");
    const bot = player("bot", [9, 9, 9, 9], []);
    const s = state(bot, { turnPhase: "action", drawnCard: card("K", 0, "drawn") });
    expect(decideBotTurn(s, 0, "medium")).toEqual({ type: "replace_card", handIndex: 0 });
  });
});

describe("bot difícil lembra o que viu dos oponentes", () => {
  const drawn = (rank: Card["rank"], value: number): Partial<GameState> => ({
    turnPhase: "action",
    drawnCard: card(rank, value, `drawn-${rank}`),
  });

  it("guarda a carta espiada com 5/6 e a mão inteira com o Rei", () => {
    const s = state(player("bot", [5, 5, 5, 5], []), {}, [player("rival", [1, 2, 3, 4], [])]);
    rememberAbilityReveal(s, "bot", "5", "rival", 2);
    expect(seenCardsOf(s, "bot", "rival")).toEqual([{ index: 2, value: 3, id: "rival-2" }]);
    rememberAbilityReveal(s, "bot", "K", "rival");
    expect(seenCardsOf(s, "bot", "rival")).toHaveLength(4);
  });

  it("só bots guardam memória, e o filtro nunca a manda para os jogadores", () => {
    const human = { ...player("ana", [5, 5, 5, 5], []), isBot: false };
    const s = state(human, {}, [player("rival", [1, 2, 3, 4], [])]);
    rememberAbilityReveal(s, "ana", "K", "rival");
    expect(s.botSeen).toBeUndefined();
    const withBot = state(player("bot", [5, 5, 5, 5], []), {}, [player("rival", [1, 2, 3, 4], [])]);
    rememberAbilityReveal(withBot, "bot", "K", "rival");
    expect(filterGameStateForPlayer(withBot, "rival").botSeen).toBeUndefined();
  });

  it("com 5/6 espia uma carta ainda não vista do rival mais perigoso", () => {
    const s = state(player("bot", [5, 5, 5, 5], []), drawn("5", 5), [
      player("longe", [9, 9, 9, 9, 9], []),
      player("perto", [1, 1], []),
    ]);
    rememberAbilityReveal(s, "bot", "5", "perto", 0);
    expect(decideBotTurn(s, 0, "hard")).toEqual({ type: "use_ability", ability: "peek_opponent", targetPlayerId: "perto", targetCardIndex: 1 });
  });

  it("com 9/10 troca a pior carta conhecida pela carta baixa que viu no oponente", () => {
    const s = state(player("bot", [10, 2, 5, 5], [0, 1]), drawn("9", 9), [player("rival", [6, 0, 8, 8], [])]);
    rememberAbilityReveal(s, "bot", "5", "rival", 1);
    expect(decideBotTurn(s, 0, "hard")).toEqual({
      type: "use_ability",
      ability: "swap",
      targetPlayerId: "bot",
      targetCardIndex: 0,
      targetPlayerId2: "rival",
      targetCardIndex3: 1,
    });
  });

  it("não troca quando o ganho é pequeno", () => {
    const s = state(player("bot", [4, 2, 5, 5], [0, 1]), drawn("9", 9), [player("rival", [6, 3, 8, 8], [])]);
    rememberAbilityReveal(s, "bot", "5", "rival", 1);
    expect(decideBotTurn(s, 0, "hard")).toEqual({ type: "discard_drawn" });
  });

  it("depois de um Vento na mão do rival, esquece as cartas dele", () => {
    const s = state(player("bot", [10, 2, 5, 5], [0, 1]), drawn("9", 9), [player("rival", [6, 0, 8, 8], [])]);
    rememberAbilityReveal(s, "bot", "K", "rival");
    applyWind(s, "outro", s.players[1]!, () => 0.3);
    expect(seenCardsOf(s, "bot", "rival")).toEqual([]);
  });

  it("a carta trazida numa troca conta como conhecida na estimativa", () => {
    const s = state(player("bot", [10, 5, 5, 5], [0]), {}, [player("rival", [0, 8, 8, 8], [])]);
    rememberAbilityReveal(s, "bot", "5", "rival", 0);
    const [mine, theirs] = [s.players[0]!.hand[0]!, s.players[1]!.hand[0]!];
    s.players[0]!.hand[0] = theirs;
    s.players[1]!.hand[0] = mine;
    delete s.players[0]!.knownCards["0"];
    expect(estimatedHandScore(s, 0)).toBe(0 + 3 * UNKNOWN_CARD_ESTIMATE);
  });

  it("o rival que mostrou cartas baixas parece mais perigoso na hora de declarar", () => {
    const bot = player("bot", [2, 2, 2, 2], [0, 1, 2, 3]);
    const unseen = state(bot, {}, [player("rival", [0, 0, 0, 0], [])]);
    const seen = structuredClone(unseen);
    rememberAbilityReveal(seen, "bot", "K", "rival");
    expect(declares(seen, "hard")).toBeLessThan(declares(unseen, "hard"));
  });
});

describe("alvo dos poderes", () => {
  const rivals = (hands: number[][], known: number[] = []) => ["voce", "b2", "b3"].map((id, i) => player(id, hands[i], known));
  const targets = (s: GameState, tries = 300) => {
    const count: Record<string, number> = {};
    for (let i = 0; i < tries; i++) {
      const action = decideBotTurn(s, 0, "hard");
      const id = "targetPlayerId" in action ? action.targetPlayerId! : action.type;
      count[id] = (count[id] ?? 0) + 1;
    }
    return count;
  };
  const withDrawn = (rank: Card["rank"], value: number, others: Player[], patch: Partial<GameState> = {}) =>
    state(player("bot", [1, 1, 1, 1], [0, 1, 2, 3]), { turnPhase: "action", drawnCard: card(rank, value, "drawn"), ...patch }, others);

  it.each([["Q", 12], ["K", 13], ["5", 5], ["A", 1]] as const)("%s: com oponentes empatados, qualquer um pode ser o alvo", (rank, value) => {
    const tied = [[9, 9, 9, 9], [9, 9, 9, 9], [9, 9, 9, 9]];
    const count = targets(withDrawn(rank, value, rivals(tied, [0])));
    expect(Object.keys(count).sort()).toEqual(["b2", "b3", "voce"]);
    for (const n of Object.values(count)) expect(n).toBeGreaterThan(50);
  });

  it("Rainha: quem tem menos cartas continua sendo o alvo, e mão cheia nunca é", () => {
    expect(targets(withDrawn("Q", 12, rivals([[9, 9, 9, 9], [9, 9, 9], [9, 9, 9, 9]])), 30)).toEqual({ b2: 30 });
  });

  it("partida com seed repete o mesmo alvo", () => {
    const s = withDrawn("Q", 12, rivals([[9, 9], [9, 9], [9, 9]]), { seed: "diario" });
    expect(Object.keys(targets(s, 30))).toHaveLength(1);
  });
});
