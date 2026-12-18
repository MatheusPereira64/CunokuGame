import { GameState, GameAction } from "@shared/schema";
import type { BotDifficulty } from "@shared/botBrain";
import { decideRosterFinish, decideRosterTurn } from "@shared/botPersonality";
import { randomUUID } from "@shared/secureRandom";
import { decideStyledFinish, decideStyledTurn, type PlayStyle } from "@shared/botStyle";

export type { BotDifficulty };

export class BotPlayer {
  id: string;
  name: string;
  difficulty: BotDifficulty;
  /** Reflexo: copia o estilo do jogador em vez de seguir a dificuldade */
  style: PlayStyle | null;

  constructor(name: string, difficulty: BotDifficulty = "medium", style: PlayStyle | null = null) {
    this.id = randomUUID();
    this.name = name;
    this.difficulty = difficulty;
    this.style = style;
  }

  decideTurn(state: GameState, playerIndex: number): GameAction {
    if (this.style) return decideStyledTurn(state, playerIndex, this.style);
    return decideRosterTurn(state, playerIndex, this.difficulty);
  }

  /** Declara Cunoku antes de comprar? Mesma regra do servidor (shared/botPersonality). */
  decideFinish(state: GameState, playerIndex: number): boolean {
    if (this.style) return decideStyledFinish(state, playerIndex, this.style);
    return decideRosterFinish(state, playerIndex, this.difficulty);
  }
}
