import { GameState, GameAction } from "@shared/schema";
import type { BotDifficulty } from "@shared/botBrain";
import { decideRosterFinish, decideRosterTurn } from "@shared/botPersonality";
import { botPlayerFields, pickBotProfiles, type BotProfile } from "@shared/botRoster";

export type { BotDifficulty };

export class BotPlayer {
  id: string;
  name: string;
  difficulty: BotDifficulty;
  /** Nome, ícone e raridade do elenco (bots antigos, restaurados de sessão, não têm) */
  profile?: BotProfile;

  constructor(name: string, difficulty: BotDifficulty = "medium", id?: string, profile?: BotProfile) {
    this.id = id ?? crypto.randomUUID();
    this.name = name;
    this.difficulty = difficulty;
    this.profile = profile;
  }

  /** Campos do jogador na mesa: nome e, se vier do elenco, rosto e raridade. */
  playerFields() {
    return this.profile ? botPlayerFields(this.profile) : { name: this.name };
  }

  decideTurn(state: GameState, playerIndex: number): GameAction {
    return decideRosterTurn(state, playerIndex, this.difficulty);
  }

  /** Declara Cunoku antes de comprar? Mesma regra do offline (shared/botPersonality). */
  decideFinish(state: GameState, playerIndex: number): boolean {
    return decideRosterFinish(state, playerIndex, this.difficulty);
  }
}

/** Sorteia bots do elenco para a dificuldade (os raros só aparecem nas mais altas). */
export function createBots(count: number, difficulty: BotDifficulty, random?: () => number, now?: Date): BotPlayer[] {
  const profiles = pickBotProfiles(count, difficulty, random, now);
  return Array.from({ length: count }).map((_, i) => {
    const profile = profiles[i];
    return new BotPlayer(profile?.name ?? `Bot ${i + 1}`, difficulty, undefined, profile);
  });
}
