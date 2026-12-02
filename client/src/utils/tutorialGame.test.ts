import { describe, expect, it } from "vitest";
import type { GameAction, GameState } from "@shared/schema";
import { BotPlayer } from "./botPlayer";
import { processBotTurn, processOfflineAction } from "./offlineGameLogic";
import { advanceTutorial, createTutorialGame, TUTORIAL_STEPS } from "./tutorialGame";

function botPlays(state: GameState): GameState {
  const bot = new BotPlayer("bot", "medium");
  let s = state;
  // O bot compra e decide; para quando a vez volta para o jogador
  for (let i = 0; i < 4 && s.players[s.currentPlayerIndex]?.isBot; i++) s = processBotTurn(s, bot, s.currentPlayerIndex);
  return s;
}

describe("tutorial jogável", () => {
  it("entrega 7, Rei e Dama nas suas compras e os passos acompanham as jogadas", () => {
    const { gameState, playerId } = createTutorialGame("Ana");
    let s = gameState;
    let step = advanceTutorial(0, s, playerId);
    const act = (action: GameAction) => {
      s = processOfflineAction(s, action, playerId);
      step = advanceTutorial(step, s, playerId);
    };
    expect(TUTORIAL_STEPS[step]).toBe("draw");

    act({ type: "draw_deck" });
    expect(s.drawnCard?.rank).toBe("7");
    expect(TUTORIAL_STEPS[step]).toBe("peek");
    act({ type: "use_ability", ability: "peek_own", targetPlayerId: playerId, targetCardIndex: 0 });
    expect(TUTORIAL_STEPS[step]).toBe("wait");

    s = botPlays(s);
    step = advanceTutorial(step, s, playerId);
    expect(TUTORIAL_STEPS[step]).toBe("drawKing");

    act({ type: "draw_deck" });
    expect(s.drawnCard?.rank).toBe("K");
    expect(TUTORIAL_STEPS[step]).toBe("replace");
    act({ type: "replace_card", handIndex: 0 });
    expect(s.players.find((p) => p.id === playerId)?.hand[0]?.rank).toBe("K");

    s = botPlays(s);
    step = advanceTutorial(step, s, playerId);
    act({ type: "draw_deck" });
    expect(s.drawnCard?.rank).toBe("Q");
    expect(TUTORIAL_STEPS[step]).toBe("discard");
    act({ type: "discard_drawn" });
    expect(TUTORIAL_STEPS[step]).toBe("cunoku");
  });

  it("se o jogador fizer outra coisa, o tutorial segue mesmo assim", () => {
    const { gameState, playerId } = createTutorialGame("Ana");
    let s = processOfflineAction(gameState, { type: "draw_deck" }, playerId);
    let step = advanceTutorial(0, s, playerId);
    // Descarta o 7 em vez de espiar
    s = processOfflineAction(s, { type: "discard_drawn" }, playerId);
    step = advanceTutorial(step, s, playerId);
    expect(TUTORIAL_STEPS[step]).toBe("wait");
  });
});
