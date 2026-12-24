import type { GameState } from "./schema";
import { parseActionLog, type ActionEvent, type ActionKind } from "./actionFeed";
import { botProfileOf } from "./botRoster";
import { botLineSignal, phraseSignal, type BotLineKey, type EmoteId, type SpokenSignal } from "./emotes";
import { didPlayerWin } from "./teams";

/** Cada bot fala no máximo uma vez nesse intervalo, para não poluir a mesa. */
export const BOT_CHAT_COOLDOWN_MS = 7000;

/** Com que frequência o bot usa uma fala só dele, em vez de um emote ou frase comum. */
const OWN_LINE_RATE = 0.65;

type Mood = "happy" | "upset";

type Moment = {
  botIds: string[];
  /** Emotes e frases comuns, que servem para qualquer bot */
  lines: SpokenSignal[];
  chance: number;
  /** Falas só daquele bot para o momento (os textos ficam em i18n-bot-lines.ts) */
  own?: readonly BotLineKey[];
  /** Junta às opções o emote preferido do bot nesse humor */
  mood?: Mood;
};

/** Emotes que combinam com cada bot: o de quando se dá bem e o de quando se dá mal. */
export const BOT_EMOTES: Record<string, Record<Mood, EmoteId>> = {
  mimi: { happy: "smirk", upset: "sad" },
  bambu: { happy: "thumbs", upset: "woozy" },
  tico: { happy: "laugh", upset: "clown" },
  rubi: { happy: "smirk", upset: "monocle" },
  dakota: { happy: "fire", upset: "angry" },
  nimbus: { happy: "rocket", upset: "woozy" },
  coral: { happy: "thumbs", upset: "wow" },
  bingo: { happy: "clown", upset: "laugh" },
  kage: { happy: "ninja", upset: "think" },
  "capitao-rum": { happy: "party", upset: "angry" },
  lupa: { happy: "monocle", upset: "think" },
  nevoa: { happy: "smirk", upset: "angry" },
  cometa: { happy: "rocket", upset: "wow" },
  ronin: { happy: "fire", upset: "think" },
  "conde-coringa": { happy: "smirk", upset: "hot" },
  arcano: { happy: "grad", upset: "monocle" },
  k0: { happy: "thumbs", upset: "think" },
  "rei-dragao": { happy: "dragon", upset: "fire" },
  rainha: { happy: "crown", upset: "angry" },
  zyx: { happy: "smirk", upset: "monocle" },
  imperador: { happy: "dragon", upset: "monocle" },
  floco: { happy: "snowman", upset: "sad" },
};

const say = phraseSignal;

/** Poderes que tiram algo de quem é atingido. */
const HITS: ReadonlySet<ActionKind> = new Set<ActionKind>(["swap", "queen", "wind", "forced"]);
/** Poderes que só olham ou travam as cartas de alguém. */
const PRIES: ReadonlySet<ActionKind> = new Set<ActionKind>(["peek", "king", "seal"]);

/** Só entra na lista quem tem algum bot para falar. */
function moment(botIds: string[], rest: Omit<Moment, "botIds">): Moment[] {
  return botIds.length ? [{ botIds, ...rest }] : [];
}

/** Fim de jogo: quem ganhou comemora, quem perdeu cumprimenta. */
function endMoments(next: GameState, bots: string[]): Moment[] {
  const winners = bots.filter((id) => didPlayerWin(next, id));
  const losers = bots.filter((id) => !winners.includes(id));
  return [
    ...moment(winners, { lines: [say("gg"), "party", say("thanks"), "smirk"], own: ["win"], mood: "happy", chance: 0.9 }),
    ...moment(losers, { lines: [say("gg"), say("close"), "sad", "clap"], own: ["lose"], mood: "upset", chance: 0.7 }),
  ];
}

/** Alguém declarou Cunoku: o bot que declarou provoca, os outros duvidam. */
function declareMoments(prev: GameState, next: GameState, bots: string[]): Moment[] {
  const declarer = next.finalRoundDeclarerId;
  if (!declarer || declarer === prev.finalRoundDeclarerId) return [];
  return [
    ...moment(bots.filter((id) => id === declarer), { lines: [say("mine"), "smirk", "monocle"], own: ["declare"], chance: 0.9 }),
    ...moment(bots.filter((id) => id !== declarer), { lines: [say("sure"), "think", "wow", "hot"], chance: 0.65 }),
  ];
}

/** O que um poder provoca: quem foi atingido reclama; se foi um bot que usou, ele provoca. */
function powerMoments({ actorId, kind, targetIds }: ActionEvent, bots: string[]): Moment[] {
  const others = targetIds.filter((id) => id !== actorId);
  const victims = bots.filter((id) => others.includes(id));
  const attacker = others.length ? bots.filter((id) => id === actorId) : [];
  if (HITS.has(kind)) {
    return [
      ...moment(victims, { lines: [say("hey"), "angry", "wow"], own: ["hit1", "hit2"], mood: "upset", chance: 0.85 }),
      ...moment(attacker, { lines: [say("mine"), "smirk", "laugh"], own: ["attack1", "attack2"], mood: "happy", chance: 0.7 }),
    ];
  }
  if (PRIES.has(kind)) {
    return [
      ...moment(victims, { lines: [say("hey"), "monocle", "think", "wow"], chance: 0.5 }),
      ...moment(attacker, { lines: ["monocle", "smirk"], mood: "happy", chance: 0.4 }),
    ];
  }
  if (kind === "joker") return moment(bots.filter((id) => id !== actorId), { lines: ["wow", "hot", say("hey")], mood: "upset", chance: 0.7 });
  return [];
}

/** Descartes: quem errou vira piada, e o descarte fora da vez impressiona a mesa. */
function discardMoments({ actorId, kind }: ActionEvent, bots: string[], turnId: string | undefined): Moment[] {
  const self = bots.filter((id) => id === actorId);
  const others = bots.filter((id) => id !== actorId);
  if (kind === "penalty_draw" || kind === "penalty_skip") {
    return [
      ...moment(others, { lines: ["laugh", "clown", "smirk", say("close")], chance: 0.75 }),
      ...moment(self, { lines: [say("oops"), "woozy"], mood: "upset", chance: 0.8 }),
    ];
  }
  if (kind === "discard" && actorId !== turnId) {
    return [
      ...moment(self, { lines: ["fire", "smirk", say("mine")], mood: "happy", chance: 0.6 }),
      ...moment(others, { lines: [say("nice"), "clap", "wow"], chance: 0.5 }),
    ];
  }
  if (kind === "draw_discard") return moment(others, { lines: ["think", "monocle", say("sure")], chance: 0.3 });
  return [];
}

/** Jogadas do próprio bot que não atingem ninguém: um emote de vez em quando, nunca uma fala. */
function quietMoments({ actorId, kind }: ActionEvent, bots: string[]): Moment[] {
  const self = bots.filter((id) => id === actorId);
  if (kind === "replace" || kind === "jack") return moment(self, { lines: ["smirk", "thumbs"], mood: "happy", chance: 0.2 });
  if (kind === "peek_own") return moment(self, { lines: ["think", "monocle", "wow", "smirk"], chance: 0.35 });
  return [];
}

/** Jogadas novas do log, da mais recente para a mais antiga. */
function playMoments(prev: GameState, next: GameState, bots: string[]): Moment[] {
  const turnId = prev.players[prev.currentPlayerIndex]?.id;
  return next.logs
    .slice(prev.logs.length)
    .reverse()
    .flatMap((line) => {
      const event = parseActionLog(line, next.players);
      return event ? [...powerMoments(event, bots), ...discardMoments(event, bots, turnId), ...quietMoments(event, bots)] : [];
    });
}

/** Momentos da partida que valem um comentário de algum bot, do mais ao menos importante. */
export function chatMoments(prev: GameState, next: GameState): Moment[] {
  const bots = next.players.filter((p) => p.isBot).map((p) => p.id);
  if (bots.length === 0) return [];
  if (!prev.winnerId && next.winnerId) return endMoments(next, bots);
  if (prev.turnPhase === "waiting" && next.turnPhase !== "waiting") {
    return moment(bots, { lines: [say("luck"), "thumbs"], own: ["start"], chance: 0.9 });
  }
  return [...declareMoments(prev, next, bots), ...playMoments(prev, next, bots)];
}

function pick<T>(options: readonly T[], rand: () => number): T {
  return options[Math.floor(rand() * options.length)]!;
}

/** Fala própria do bot do elenco quase sempre; senão, um emote ou frase, com o preferido dele no meio. */
function signalFor(state: GameState, botId: string, { lines, own, mood }: Moment, rand: () => number): SpokenSignal {
  const player = state.players.find((p) => p.id === botId);
  const profile = player && botProfileOf(player);
  if (profile && own && rand() < OWN_LINE_RATE) return botLineSignal(profile.id, pick(own, rand));
  const favorite = profile && mood ? BOT_EMOTES[profile.id]?.[mood] : undefined;
  return pick(favorite ? [favorite, ...lines] : lines, rand);
}

/**
 * A fala de um bot para a mudança de estado, ou null. Só um bot fala por vez, e só se o
 * `canTalk` deixar (cooldown de quem chama).
 */
export function pickBotLine(
  prev: GameState,
  next: GameState,
  rand: () => number,
  canTalk: (botId: string) => boolean,
): { botId: string; signal: SpokenSignal } | null {
  for (const moment of chatMoments(prev, next)) {
    const eligible = moment.botIds.filter(canTalk);
    if (eligible.length === 0 || rand() >= moment.chance) continue;
    const botId = pick(eligible, rand);
    return { botId, signal: signalFor(next, botId, moment, rand) };
  }
  return null;
}
