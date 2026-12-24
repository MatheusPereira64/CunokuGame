import { applyBotReactions } from "@shared/cardPowers";
import { carryToNextMatch, DEFAULT_RULES, newTournament, roomRulesSchema, type RoomRules } from "@shared/roomRules";
import type { GameState, Player, Room } from "@shared/schema";
import { filterGameStateForPlayer, SPECTATOR_ID } from "@shared/gameFilter";
import { GameLogic } from "./game";
import { BotPlayer, createBots, type BotDifficulty } from "./bot";
import { autoPlayDisconnectedTurn, autoPlayTimedOutTurn, syncTurnClock } from "./disconnectTurn";
import type { IStorage } from "./storage";
import { EMOTE_COOLDOWN_MS, isTableSignal } from "@shared/emotes";
import type { ModerationStore } from "@shared/moderationService";
import { isReportReason } from "@shared/reportReasons";
import { allowedName } from "@shared/nameFilter";
import { BOT_CHAT_COOLDOWN_MS, pickBotLine } from "@shared/botChat";
import { recordFinishedMatch, type RecordedReward } from "./competition";
import type { CompetitionStore } from "./competitionStore";
import { QUICK_MATCH_MODE } from "@shared/matchQueue";

export type RoomMessenger = {
  /** Envia JSON a um jogador conectado. */
  send(playerId: string, msg: unknown): void;
  /** Broadcast; se excludePlayerId, não envia a ele. Filtra game_state por jogador. */
  broadcast(msg: unknown, excludePlayerId?: string | null): void;
  getConnectedPlayerIds(): string[];
  connectionCount(): number;
};

export type PlayerLook = { iconId?: string; accent?: string };

/** O valor vem do cliente e é reenviado aos outros: aceita só o formato de um id. */
function cleanLookId(value: unknown): string | undefined {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{1,32}$/.test(value) ? value : undefined;
}

export type RoomSessionData = {
  playerNames: Map<string, string>;
  /** Ícone e cor do perfil de cada jogador. */
  playerLooks: Map<string, PlayerLook>;
  bots: BotPlayer[];
  /** playerId da sala → conta do ranking, validada pelo token no join. */
  rankPlayerIds: Map<string, string>;
  /** Última vez avisada por push ("rodada:assento:jogador"), para não repetir o aviso */
  lastTurnPush?: string;
  /** Regras escolhidas pelo host na sala de espera */
  rules?: RoomRules;
  lastEmoteAt: Map<string, number>;
  /** Quantas denúncias cada jogador já mandou nesta sala */
  reportsSent: Map<string, number>;
};

export function createEmptySession(): RoomSessionData {
  return { playerNames: new Map(), playerLooks: new Map(), bots: [], rankPlayerIds: new Map(), lastEmoteAt: new Map(), reportsSent: new Map() };
}

export function serializeBots(bots: BotPlayer[]): { id: string; name: string; difficulty: BotDifficulty }[] {
  return bots.map((b) => ({ id: b.id, name: b.name, difficulty: b.difficulty }));
}

export function deserializeBots(
  raw: { id: string; name: string; difficulty: BotDifficulty }[],
): BotPlayer[] {
  return raw.map((b) => new BotPlayer(b.name, b.difficulty, b.id));
}

export function buildLobbyPlayers(session: RoomSessionData, connectedIds: string[]): Player[] {
  // Cada jogador uma vez só, mesmo que a lista de conexões venha repetida
  return Array.from(new Set(connectedIds), (id) => ({
    id,
    name: session.playerNames.get(id) || `Player ${id.substring(0, 4)}`,
    isBot: false,
    isConnected: true,
    hand: [],
    score: 0,
    knownCards: {},
    ...session.playerLooks.get(id),
  }));
}

export async function handleJoinMessage(
  storage: IStorage,
  session: RoomSessionData,
  messenger: RoomMessenger,
  msg: { code: string; playerId: string; name: string; rankToken?: unknown; iconId?: unknown; accent?: unknown },
  registerConnection: (playerId: string) => void,
  /** Envio direto no socket que está entrando (antes de estar no mapa). */
  reply: (msg: unknown) => void,
  scheduleFollowUp?: (roomCode: string, state: GameState) => void,
  competition?: CompetitionStore,
  moderation?: ModerationStore,
): Promise<void> {
  const { code, playerId, rankToken } = msg;
  // Nome ofensivo vira o nome neutro da sala; o app já avisa antes de chegar aqui
  const name = allowedName(msg.name) || (msg.name ? neutralName(playerId) : "");
  const room = await storage.getRoom(code);
  if (!room) {
    reply({ type: "error", message: "Room not found" });
    return;
  }

  const maxPlayers = (room as { maxPlayers?: number }).maxPlayers || 4;

  await rememberRankAccount(competition, session, playerId, rankToken);
  const muted = await mutedPlayers(moderation, session, [...messenger.getConnectedPlayerIds(), playerId, room.hostId]);

  if (room.gameState) {
    const state = room.gameState as GameState;
    const existing = state.players.find((p) => p.id === playerId && !p.isBot);
    if (!existing) {
      reply({ type: "error", message: "Game has already started" });
      return;
    }
    existing.isConnected = true;
    if (name) {
      existing.name = name;
      session.playerNames.set(playerId, name);
    }
    registerConnection(playerId);
    sendMuted(messenger, muted);
    const synced = syncTurnClock(state);
    await storage.updateGameState(code, synced);
    messenger.broadcast({ type: "game_state", state: synced });
    scheduleFollowUp?.(code, synced);
    return;
  }

  if (
    messenger.connectionCount() >= maxPlayers &&
    !messenger.getConnectedPlayerIds().includes(playerId)
  ) {
    reply({
      type: "error",
      message: `Room is full (max ${maxPlayers} players)`,
    });
    return;
  }

  // O dono da sala bloqueou esta conta: para ela, a sala não existe. Na fila rápida ninguém escolhe a mesa
  if (room.gameMode !== QUICK_MATCH_MODE && muted.get(room.hostId)?.includes(playerId)) {
    reply({ type: "error", message: "Room not found" });
    return;
  }

  registerConnection(playerId);
  sendMuted(messenger, muted);
  // Reabrindo o app sem o nome guardado na aba, o nome que a sala já conhecia continua
  if (name || !session.playerNames.has(playerId)) session.playerNames.set(playerId, name);
  session.playerLooks.set(playerId, { iconId: cleanLookId(msg.iconId), accent: cleanLookId(msg.accent) });

  broadcastLobby(session, messenger, room.hostId, maxPlayers);
  messenger.broadcast({ type: "player_joined", playerId, name }, playerId);
}

/** Nome de quem entrou sem nome ou com um que não pode aparecer. */
function neutralName(playerId: string): string {
  return `Player ${playerId.substring(0, 4)}`;
}

/** Quem cada jogador da mesa bloqueou, em ids da sala. Falha aqui nunca impede de entrar. */
async function mutedPlayers(
  moderation: ModerationStore | undefined,
  session: RoomSessionData,
  playerIds: string[],
): Promise<Map<string, string[]>> {
  const muted = new Map<string, string[]>();
  const accounts = Array.from(new Set(playerIds)).flatMap((id) => {
    const account = session.rankPlayerIds.get(id);
    return account ? [{ id, account }] : [];
  });
  if (!moderation || accounts.length < 2) return muted;
  try {
    const blocks = await moderation.blocksAmong(accounts.map((a) => a.account));
    for (const viewer of accounts) {
      const blocked = blocks.get(viewer.account);
      if (blocked) muted.set(viewer.id, accounts.filter((a) => blocked.has(a.account)).map((a) => a.id));
    }
  } catch (e) {
    console.error("Failed to load blocks", e);
  }
  return muted;
}

function sendMuted(messenger: RoomMessenger, muted: Map<string, string[]>): void {
  for (const [viewerId, ids] of Array.from(muted)) messenger.send(viewerId, { type: "muted_players", ids });
}

/** Denúncias por pessoa em cada sala: chega para a mesa inteira. */
const MAX_REPORTS_PER_ROOM = 10;

/**
 * Denúncia feita na mesa, com ou sem conta. O nome e a conta do denunciado vêm da sala, nunca de quem denuncia.
 * Responde para o app só agradecer quando a denúncia foi mesmo gravada.
 */
export async function handleReportPlayer(
  session: RoomSessionData,
  messenger: RoomMessenger,
  moderation: ModerationStore,
  roomCode: string,
  playerId: string,
  msg: { targetId?: unknown; reason?: unknown },
): Promise<void> {
  const targetId = typeof msg.targetId === "string" ? msg.targetId : "";
  const targetName = session.playerNames.get(targetId);
  if (!targetName || targetId === playerId || !isReportReason(msg.reason)) return;
  const sent = session.reportsSent.get(playerId) ?? 0;
  let ok = sent < MAX_REPORTS_PER_ROOM;
  if (ok) {
    session.reportsSent.set(playerId, sent + 1);
    const account = session.rankPlayerIds.get(targetId);
    try {
      await moderation.report({
        kind: account ? "account" : "guest",
        targetKey: account ?? `${roomCode}:${targetId}`,
        targetName,
        reporterKey: session.rankPlayerIds.get(playerId) ?? `${roomCode}:${playerId}`,
        reason: msg.reason,
        roomCode,
      });
    } catch (e) {
      ok = false;
      console.error("Failed to save report", e);
    }
  }
  messenger.send(playerId, { type: "report_result", targetId, ok });
}

/** Bloqueio feito na mesa. Só fica guardado entre duas contas; o app já esconde a pessoa nesta mesa. */
export async function handleBlockPlayer(
  session: RoomSessionData,
  moderation: ModerationStore,
  playerId: string,
  targetId: unknown,
): Promise<void> {
  const me = session.rankPlayerIds.get(playerId);
  const target = typeof targetId === "string" ? session.rankPlayerIds.get(targetId) : undefined;
  if (!me || !target || me === target) return;
  try {
    await moderation.block(me, target);
  } catch (e) {
    console.error("Failed to save block", e);
  }
}

/** Estado da sala de espera para todos: jogadores, host, vagas e as regras escolhidas. */
function broadcastLobby(session: RoomSessionData, messenger: RoomMessenger, hostId: string, maxPlayers: number) {
  messenger.broadcast(
    {
      type: "lobby_state",
      players: buildLobbyPlayers(session, messenger.getConnectedPlayerIds()),
      hostId,
      maxPlayers,
      rules: session.rules ?? DEFAULT_RULES,
    },
    null,
  );
}

/** Host muda as regras antes de começar; todos na sala veem na hora. */
export async function handleSetRules(
  storage: IStorage,
  session: RoomSessionData,
  messenger: RoomMessenger,
  roomCode: string,
  playerId: string,
  rules: unknown,
): Promise<void> {
  const room = await storage.getRoom(roomCode);
  if (!room || room.hostId !== playerId || room.gameState) return;
  const parsed = roomRulesSchema.safeParse(rules);
  if (!parsed.success) return;
  session.rules = parsed.data;
  broadcastLobby(session, messenger, room.hostId, room.maxPlayers ?? 4);
}

/**
 * Alguém quer só assistir: não ocupa vaga nem entra na partida. Recebe o estado público agora
 * e, depois, os mesmos broadcasts da sala.
 */
export async function handleWatchMessage(
  storage: IStorage,
  session: RoomSessionData,
  messenger: RoomMessenger,
  code: string,
  reply: (msg: unknown) => void,
): Promise<boolean> {
  const room = await storage.getRoom(code);
  if (!room) {
    reply({ type: "error", message: "Room not found" });
    return false;
  }
  if (room.gameState) {
    reply({ type: "game_state", state: filterGameStateForPlayer(room.gameState as GameState, SPECTATOR_ID) });
  } else {
    reply({
      type: "lobby_state",
      players: buildLobbyPlayers(session, messenger.getConnectedPlayerIds()),
      hostId: room.hostId,
      maxPlayers: (room as { maxPlayers?: number }).maxPlayers || 4,
    });
  }
  return true;
}

/** Marca o jogador como desconectado se não houver outro socket dele. */
export async function handlePlayerDisconnect(
  storage: IStorage,
  messenger: RoomMessenger,
  roomCode: string,
  playerId: string,
  scheduleFollowUp?: (roomCode: string, state: GameState) => void,
): Promise<void> {
  if (messenger.getConnectedPlayerIds().includes(playerId)) return;
  const room = await storage.getRoom(roomCode);
  if (!room?.gameState) return;
  const state = room.gameState as GameState;
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.isBot || !player.isConnected) return;
  player.isConnected = false;
  const synced = syncTurnClock(state);
  await storage.updateGameState(roomCode, synced);
  messenger.broadcast({ type: "game_state", state: synced });
  scheduleFollowUp?.(roomCode, synced);
}

/** Compra e descarta pelo jogador que não voltou a tempo. */
export async function resolveDisconnectedTurn(
  storage: IStorage,
  messenger: RoomMessenger,
  roomCode: string,
  playerId: string,
): Promise<GameState | null> {
  const room = await storage.getRoom(roomCode);
  const state = room?.gameState as GameState | undefined;
  if (state?.reconnectPlayerId !== playerId) return null;
  const next = autoPlayDisconnectedTurn(state);
  if (next === state) return state;
  await storage.updateGameState(roomCode, next);
  messenger.broadcast({ type: "game_state", state: next });
  return next;
}

/** Tempo da vez acabou: joga por quem estava conectado e não jogou. */
export async function resolveTimedOutTurn(
  storage: IStorage,
  messenger: RoomMessenger,
  roomCode: string,
): Promise<GameState | null> {
  const room = await storage.getRoom(roomCode);
  const state = room?.gameState as GameState | undefined;
  if (!state) return null;
  const next = autoPlayTimedOutTurn(state);
  if (next === state) return state;
  await storage.updateGameState(roomCode, next);
  messenger.broadcast({ type: "game_state", state: next });
  return next;
}

/**
 * Revanche: nova partida na mesma sala, com quem ainda está conectado e os mesmos bots.
 * Dois pedidos ao mesmo tempo não criam duas partidas: o segundo já encontra a nova em andamento.
 */
export async function handleRematch(
  storage: IStorage,
  messenger: RoomMessenger,
  roomCode: string,
  playerId: string,
  scheduleBot: (roomCode: string, state: GameState) => void,
): Promise<void> {
  const room = await storage.getRoom(roomCode);
  const state = room?.gameState as GameState | undefined;
  if (!room || !state?.winnerId || state.dailyDay) return;
  if (!state.players.some((p) => p.id === playerId && !p.isBot)) return;

  const connected = new Set(messenger.getConnectedPlayerIds());
  const players: Player[] = state.players
    .filter((p) => p.isBot || connected.has(p.id))
    .map((p) => ({
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      isConnected: true,
      hand: [],
      score: 0,
      knownCards: {},
      ...(p.iconId ? { iconId: p.iconId } : {}),
      ...(p.accent ? { accent: p.accent } : {}),
      // Sem isso o bot perde a raridade e a personalidade na revanche
      ...(p.botId ? { botId: p.botId } : {}),
    }));
  if (players.length < 2) {
    messenger.send(playerId, { type: "error", message: "Need at least 2 players (including bots) to start" });
    return;
  }

  const next = syncTurnClock(GameLogic.createInitialState(players, carryToNextMatch(state)));
  await storage.updateGameState(roomCode, next);
  await storage.updateRoomStatus(roomCode, "playing");
  messenger.broadcast({ type: "game_state", state: next });
  scheduleBot(roomCode, next);
}

export async function handleStartGame(
  storage: IStorage,
  session: RoomSessionData,
  messenger: RoomMessenger,
  roomCode: string,
  playerId: string,
  scheduleBot: (roomCode: string, state: GameState) => void,
): Promise<void> {
  if (!roomCode) {
    messenger.send(playerId, {
      type: "error",
      message: "No room associated with connection. Please reconnect.",
    });
    return;
  }

  const room = await storage.getRoom(roomCode);
  if (!room) {
    messenger.send(playerId, { type: "error", message: "Room not found" });
    return;
  }

  if (room.gameState) return;

  const quickMatch = room.gameMode === QUICK_MATCH_MODE;
  if (room.hostId !== playerId && !quickMatch) {
    messenger.send(playerId, { type: "error", message: "Only the host can start the game" });
    return;
  }

  const connectedPlayers = messenger.getConnectedPlayerIds();
  if (connectedPlayers.length < 2) {
    messenger.send(playerId, {
      type: "error",
      message: "Need at least 2 players to start",
    });
    return;
  }

  const players: Player[] = connectedPlayers.map((id) => ({
    id,
    name: session.playerNames.get(id) || `Player ${id.substring(0, 4)}`,
    isBot: false,
    isConnected: true,
    hand: [],
    score: 0,
    knownCards: {},
    ...session.playerLooks.get(id),
  }));

  const maxPlayers = (room as { maxPlayers?: number }).maxPlayers || 4;
  const botCount = (room as { botCount?: number }).botCount || 0;
  const botDifficulty = (room.botDifficulty as BotDifficulty) || "medium";
  const availableSlots = maxPlayers - players.length;
  const botsToAdd = Math.min(botCount, availableSlots);

  if (botsToAdd > 0) {
    const bots = createBots(botsToAdd, botDifficulty);
    session.bots = bots;
    for (const bot of bots) {
      players.push({
        id: bot.id,
        ...bot.playerFields(),
        isBot: true,
        isConnected: true,
        hand: [],
        score: 0,
        knownCards: {},
      });
    }
  }

  if (players.length < 2) {
    messenger.send(playerId, {
      type: "error",
      message: "Need at least 2 players (including bots) to start",
    });
    return;
  }

  const rules = session.rules;
  const newState = syncTurnClock(
    GameLogic.createInitialState(players, rules ? { rules, tournament: newTournament(rules.tournamentTarget) } : {}),
  );
  await storage.updateGameState(roomCode, newState);
  await storage.updateRoomStatus(roomCode, "playing");
  messenger.broadcast({ type: "game_state", state: newState });
  // Um bot cumprimenta a mesa
  botTalk(session, messenger, { ...newState, turnPhase: "waiting" }, newState);
  scheduleBot(roomCode, newState);
}

/** Bot fácil não reage: o descarte rápido é o que torna os outros níveis mais espertos. */
function botsReact(state: GameState, room: Room, session?: RoomSessionData): GameState {
  const fallback = (room.botDifficulty as BotDifficulty) || "medium";
  return applyBotReactions(
    state,
    (s, botId, cardIndex) => GameLogic.processAction(s, { type: "matched_discard", cardIndex }, botId).newState,
    (botId) => (session?.bots.find((b) => b.id === botId)?.difficulty ?? fallback) !== "easy",
  );
}

/** As reações saem num estado à parte, para a mesa animar o descarte do bot depois da jogada. */
async function broadcastBotReactions(
  storage: IStorage,
  messenger: RoomMessenger,
  roomCode: string,
  room: Room,
  state: GameState,
  session?: RoomSessionData,
): Promise<GameState> {
  if (state.winnerId) return state;
  const reacted = botsReact(state, room, session);
  if (reacted === state) return state;
  const synced = syncTurnClock(reacted);
  await storage.updateGameState(roomCode, synced);
  messenger.broadcast({ type: "game_state", state: synced });
  return synced;
}

/**
 * Quem manda uma ação está conectado. Um aviso de desconexão atrasado pode ter marcado o
 * contrário, e aí o servidor jogaria a vez dele sozinho ao fim da janela de reconexão.
 */
function markActingPlayerConnected(state: GameState, playerId: string): void {
  const player = state.players.find((p) => p.id === playerId);
  if (player && !player.isBot && !player.isConnected) player.isConnected = true;
}

export async function handlePlayerAction(
  storage: IStorage,
  messenger: RoomMessenger,
  roomCode: string,
  playerId: string,
  action: unknown,
  scheduleBot: (roomCode: string, state: GameState) => void,
  session?: RoomSessionData,
  competition?: CompetitionStore,
): Promise<void> {
  if (!roomCode || !playerId) return;

  const room = await storage.getRoom(roomCode);
  if (!room?.gameState) return;

  const state = room.gameState as GameState;
  if (state.winnerId) return;
  markActingPlayerConnected(state, playerId);
  const result = GameLogic.processAction(state, action as never, playerId);
  result.newState = syncTurnClock(result.newState);

  await storage.updateGameState(roomCode, result.newState);
  messenger.broadcast({ type: "game_state", state: result.newState });
  sendRewards(messenger, await settleFinishedMatch(competition, room, result.newState, session));

  if ((action as { type?: string }).type === "declare_finish" && result.newState.isFinalRound) {
    const declarer = result.newState.players.find((p) => p.id === playerId);
    if (declarer) {
      messenger.broadcast({ type: "cunoku_declared", playerName: declarer.name });
    }
  }

  if (result.privateMessage) {
    messenger.send(playerId, {
      type: "private_info",
      message: result.privateMessage.message,
      card: result.privateMessage.card,
      playerName: result.privateMessage.playerName,
      targetPlayerId: result.privateMessage.targetPlayerId,
      targetCardIndex: result.privateMessage.targetCardIndex,
    });
  }

  if (result.swapInfo) {
    messenger.broadcast({ type: "card_swap", swapInfo: result.swapInfo });
  }

  if (result.privateReveal) {
    messenger.send(playerId, {
      type: "private_reveal",
      reveals: result.privateReveal.reveals,
      durationMs: result.privateReveal.durationMs,
    });
  }

  const settled = await broadcastBotReactions(storage, messenger, roomCode, room, result.newState, session);
  botTalk(session, messenger, state, settled);
  const next = settled.players[settled.currentPlayerIndex];
  if (!settled.winnerId && (next?.isBot || settled.reconnectDeadline || settled.turnDeadline)) {
    scheduleBot(roomCode, settled);
  }
}

/** Mostra à sala a última coisa que o bot fez, a partir das linhas novas do log. */
function announceBotLog(messenger: RoomMessenger, botName: string, newLogs: string[]): void {
  const lastBotLog = newLogs.filter((log) => log.includes(botName)).at(-1);
  if (!lastBotLog) return;
  messenger.broadcast({ type: "bot_action", botName, message: lastBotLog.replace(`${botName} `, "") });
}

export async function executeBotTurn(
  storage: IStorage,
  session: RoomSessionData,
  messenger: RoomMessenger,
  roomCode: string,
  scheduleBot: (roomCode: string, state: GameState) => void,
  competition?: CompetitionStore,
): Promise<void> {
  const room = await storage.getRoom(roomCode);
  if (!room?.gameState) return;

  let updatedState = room.gameState as GameState;
  if (updatedState.winnerId) return;
  const currentPlayer = updatedState.players[updatedState.currentPlayerIndex];
  if (!currentPlayer?.isBot) return;
  const before = updatedState;

  // Salas do desafio diário nascem fora do lobby: o bot é reconstruído a partir do estado
  const bot =
    session.bots.find((b) => b.id === currentPlayer.id) ??
    new BotPlayer(currentPlayer.name, (room.botDifficulty as BotDifficulty) || "medium", currentPlayer.id);

  const playerIdx = updatedState.players.findIndex((p) => p.id === currentPlayer.id);

  if (
    updatedState.turnPhase === "draw" &&
    !updatedState.isFinalRound &&
    bot.decideFinish(updatedState, playerIdx)
  ) {
    const logsBefore = [...updatedState.logs];
    const finishResult = GameLogic.processAction(
      updatedState,
      { type: "declare_finish" },
      currentPlayer.id,
    );
    updatedState = finishResult.newState;

    announceBotLog(messenger, currentPlayer.name, updatedState.logs.slice(logsBefore.length));

    await storage.updateGameState(roomCode, updatedState);
    messenger.broadcast({ type: "game_state", state: updatedState });

    if (updatedState.isFinalRound) {
      messenger.broadcast({ type: "cunoku_declared", playerName: currentPlayer.name });
    }
  } else {
    const logsBefore = [...updatedState.logs];
    const action = bot.decideTurn(updatedState, playerIdx);
    const result = GameLogic.processAction(updatedState, action, currentPlayer.id);
    updatedState = result.newState;

    announceBotLog(messenger, currentPlayer.name, updatedState.logs.slice(logsBefore.length));

    await storage.updateGameState(roomCode, updatedState);
    const rewards = await settleFinishedMatch(competition, room, updatedState, session);
    messenger.broadcast({ type: "game_state", state: updatedState });
    sendRewards(messenger, rewards);
  }

  updatedState = await broadcastBotReactions(storage, messenger, roomCode, room, updatedState, session);
  botTalk(session, messenger, before, updatedState);
  const synced = syncTurnClock(updatedState);
  if (synced !== updatedState) {
    updatedState = synced;
    await storage.updateGameState(roomCode, updatedState);
    messenger.broadcast({ type: "game_state", state: updatedState });
  }

  const next = updatedState.players[updatedState.currentPlayerIndex];
  if (!updatedState.winnerId && (next?.isBot || updatedState.reconnectDeadline || updatedState.turnDeadline)) {
    scheduleBot(roomCode, updatedState);
  }
}

/** O token nunca é confiado sem validação: é ele que liga o jogador da sala à conta do ranking. */
async function rememberRankAccount(
  competition: CompetitionStore | undefined,
  session: RoomSessionData,
  playerId: string,
  rankToken: unknown,
): Promise<void> {
  if (!competition || typeof rankToken !== "string" || !rankToken) return;
  try {
    const account = await competition.getAccountByToken(rankToken);
    if (account) session.rankPlayerIds.set(playerId, account.id);
  } catch (e) {
    console.error("Failed to validate rank token", e);
  }
}

/** Registra o resultado uma única vez; falha de ranking nunca pode travar a partida. */
async function settleFinishedMatch(
  competition: CompetitionStore | undefined,
  room: Room,
  state: GameState,
  session: RoomSessionData | undefined,
): Promise<RecordedReward[]> {
  if (!state.winnerId || !competition || !session) return [];
  try {
    return await recordFinishedMatch(competition, room, state, session.rankPlayerIds);
  } catch (e) {
    console.error("Failed to record match result", e);
    return [];
  }
}

function sendRewards(messenger: RoomMessenger, rewards: RecordedReward[]): void {
  for (const { playerId, reward } of rewards) {
    messenger.send(playerId, { type: "match_reward", ...reward });
  }
}

/** De vez em quando um bot comenta o que acabou de acontecer (frase pronta ou emote). */
export function botTalk(
  session: RoomSessionData | undefined,
  messenger: RoomMessenger,
  prev: GameState,
  next: GameState,
  now = Date.now(),
  rand: () => number = Math.random,
): void {
  if (!session) return;
  const line = pickBotLine(prev, next, rand, (id) => now - (session.lastEmoteAt.get(id) ?? 0) >= BOT_CHAT_COOLDOWN_MS);
  if (!line) return;
  session.lastEmoteAt.set(line.botId, now);
  messenger.broadcast({ type: "emote", playerId: line.botId, emoteId: line.signal });
}

export function handleEmote(
  session: RoomSessionData,
  messenger: RoomMessenger,
  playerId: string,
  emoteId: unknown,
  now = Date.now(),
): void {
  if (!isTableSignal(emoteId)) return;
  const last = session.lastEmoteAt.get(playerId) ?? 0;
  // Pequena folga em relação ao cooldown do cliente por causa da latência
  if (now - last < EMOTE_COOLDOWN_MS - 250) return;
  session.lastEmoteAt.set(playerId, now);
  messenger.broadcast({ type: "emote", playerId, emoteId });
}

type SocketLike = { send: (data: string) => void; open: boolean };

/**
 * Cria messenger que filtra game_state por jogador.
 * Espectadores (getSpectators) recebem os broadcasts, que já são públicos, com o estado sem nenhuma face.
 */
export function createFilteringMessenger(
  getSocket: (playerId: string) => SocketLike | undefined,
  getIds: () => string[],
  getSpectators: () => SocketLike[] = () => [],
  /** Chamado a cada estado de partida transmitido (ex.: avisar por push quem é a vez) */
  onGameState?: (state: GameState, connectedIds: string[]) => void,
): RoomMessenger {
  const sendRaw = (playerId: string, msg: unknown) => {
    const sock = getSocket(playerId);
    if (sock?.open) {
      sock.send(JSON.stringify(msg));
    }
  };

  const notifyGameState = (state: GameState) => {
    if (!onGameState) return;
    try {
      onGameState(state, getIds());
    } catch {
      // Aviso por push nunca pode travar a partida
    }
  };

  return {
    send: sendRaw,
    broadcast(msg: unknown, excludePlayerId?: string | null) {
      const m = msg as { type?: string; state?: GameState };
      const state = m.type === "game_state" ? m.state : undefined;
      if (state) notifyGameState(state);
      // Cada um recebe a partida só com as cartas que pode ver
      const viewFor = (viewerId: string) => (state ? { ...m, state: filterGameStateForPlayer(state, viewerId) } : msg);
      for (const id of getIds()) {
        if (id !== excludePlayerId) sendRaw(id, viewFor(id));
      }
      const spectators = getSpectators().filter((sock) => sock.open);
      if (spectators.length === 0) return;
      const data = JSON.stringify(viewFor(SPECTATOR_ID));
      for (const sock of spectators) sock.send(data);
    },
    getConnectedPlayerIds: getIds,
    connectionCount: () => getIds().length,
  };
}
