import { describe, expect, it } from "vitest";
import type { GameState, Room } from "@shared/schema";
import type { IStorage } from "./storage";
import {
  createEmptySession,
  createFilteringMessenger,
  handleJoinMessage,
  handlePlayerDisconnect,
  handleStartGame,
} from "./roomHandlers";
import { QUICK_MATCH_MODE } from "@shared/matchQueue";

function playingRoom(): Room {
  const state: GameState = {
    deck: [],
    discardPile: [],
    players: [
      {
        id: "p1",
        name: "Ana",
        isBot: false,
        isConnected: true,
        hand: [],
        score: 0,
        knownCards: {},
      },
    ],
    currentPlayerIndex: 0,
    turnPhase: "draw",
    drawnCard: null,
    drawnFromDiscard: false,
    round: 1,
    winnerId: null,
    logs: [],
  };
  return {
    id: 1,
    code: "ABCD",
    hostId: "p1",
    status: "playing",
    gameMode: "multiplayer",
    botDifficulty: "medium",
    maxPlayers: 4,
    botCount: 0,
    gameState: state,
    createdAt: new Date(),
  };
}

function memoryStorage(initial: Room): IStorage & { room: Room } {
  const box = { room: initial };
  return {
    get room() {
      return box.room;
    },
    set room(value: Room) {
      box.room = value;
    },
    async createRoom() {
      throw new Error("unused");
    },
    async getRoom() {
      return box.room;
    },
    async listRooms() {
      return [box.room];
    },
    async updateGameState(_code, state) {
      box.room = { ...box.room, gameState: state };
      return box.room;
    },
    async updateRoomStatus(_code, status) {
      box.room = { ...box.room, status };
      return box.room;
    },
  };
}

describe("reentrada na partida", () => {
  it("devolve o estado a quem já está na mesa", async () => {
    const store = memoryStorage(playingRoom());
    store.room.gameState!.players[0]!.isConnected = false;
    store.room.gameState!.reconnectDeadline = Date.now() + 50_000;
    store.room.gameState!.reconnectPlayerId = "p1";
    const sent: unknown[] = [];
    const messenger = createFilteringMessenger(
      () => ({ open: true, send: (data) => sent.push(JSON.parse(data)) }),
      () => ["p1"],
    );

    await handleJoinMessage(
      store,
      createEmptySession(),
      messenger,
      { code: "ABCD", playerId: "p1", name: "Ana" },
      () => undefined,
      () => undefined,
    );

    expect(store.room.gameState?.players[0]?.isConnected).toBe(true);
    expect(store.room.gameState?.reconnectDeadline).toBeNull();
    expect(store.room.gameState?.reconnectPlayerId).toBeNull();
    expect(sent.some((m) => (m as { type?: string }).type === "game_state")).toBe(true);
  });

  it("app reaberto sem o nome guardado mantém o nome do assento", async () => {
    const store = memoryStorage(playingRoom());
    const messenger = createFilteringMessenger(
      () => ({ open: true, send: () => undefined }),
      () => ["p1"],
    );
    await handleJoinMessage(store, createEmptySession(), messenger, { code: "ABCD", playerId: "p1", name: "" }, () => undefined, () => undefined);
    expect(store.room.gameState?.players[0]?.name).toBe("Ana");
  });

  it("na sala de espera, reentrar sem nome não apaga o nome já conhecido", async () => {
    const store = memoryStorage({ ...playingRoom(), status: "waiting", gameState: null });
    const session = createEmptySession();
    session.playerNames.set("p1", "Ana");
    const messenger = createFilteringMessenger(
      () => ({ open: true, send: () => undefined }),
      () => ["p1"],
    );
    await handleJoinMessage(store, session, messenger, { code: "ABCD", playerId: "p1", name: "" }, () => undefined, () => undefined);
    expect(session.playerNames.get("p1")).toBe("Ana");
  });

  it("marca desconexão quando o socket some", async () => {
    const store = memoryStorage(playingRoom());
    const messenger = createFilteringMessenger(
      () => undefined,
      () => [],
    );
    await handlePlayerDisconnect(store, messenger, "ABCD", "p1");
    expect(store.room.gameState?.players[0]?.isConnected).toBe(false);
    expect(store.room.gameState?.reconnectPlayerId).toBe("p1");
    expect(store.room.gameState?.reconnectDeadline).toBeGreaterThan(Date.now());
  });

  it("na fila rápida qualquer jogador inicia, e só uma vez", async () => {
    const store = memoryStorage({ ...playingRoom(), gameMode: QUICK_MATCH_MODE, status: "waiting", gameState: null });
    const session = createEmptySession();
    session.playerNames.set("p1", "Ana");
    session.playerNames.set("p2", "Bia");
    const sent: { to: string; msg: { type?: string } }[] = [];
    const messenger = createFilteringMessenger(
      (id) => ({ open: true, send: (data) => sent.push({ to: id, msg: JSON.parse(data) }) }),
      () => ["p1", "p2"],
    );

    await handleStartGame(store, session, messenger, "ABCD", "p2", () => undefined);
    const started = store.room.gameState;
    expect(started?.players.map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(sent.some((s) => s.msg.type === "error")).toBe(false);

    await handleStartGame(store, session, messenger, "ABCD", "p1", () => undefined);
    expect(store.room.gameState).toBe(started);
  });

  it("fora da fila rápida só o host inicia", async () => {
    const store = memoryStorage({ ...playingRoom(), status: "waiting", gameState: null });
    const sent: { type?: string; message?: string }[] = [];
    const messenger = createFilteringMessenger(
      () => ({ open: true, send: (data) => sent.push(JSON.parse(data)) }),
      () => ["p1", "p2"],
    );
    await handleStartGame(store, createEmptySession(), messenger, "ABCD", "p2", () => undefined);
    expect(store.room.gameState).toBeNull();
    expect(sent).toContainEqual({ type: "error", message: "Only the host can start the game" });
  });

  it("recusa quem não estava na partida", async () => {
    const store = memoryStorage(playingRoom());
    const replies: unknown[] = [];
    const messenger = createFilteringMessenger(
      () => undefined,
      () => [],
    );
    await handleJoinMessage(
      store,
      createEmptySession(),
      messenger,
      { code: "ABCD", playerId: "stranger", name: "Bob" },
      () => undefined,
      (msg) => replies.push(msg),
    );
    expect(replies).toEqual([{ type: "error", message: "Game has already started" }]);
  });
});

describe("aparência na sala de espera", () => {
  const waitingRoom = { hostId: "p1", gameState: null, maxPlayers: 6 } as unknown as Room;
  const storage = { getRoom: async () => waitingRoom } as unknown as IStorage;

  async function join(iconId: unknown, accent: unknown) {
    const session = createEmptySession();
    const sent: { type: string; players?: { iconId?: string; accent?: string }[]; maxPlayers?: number }[] = [];
    const ids: string[] = [];
    await handleJoinMessage(
      storage,
      session,
      {
        broadcast: (m: never) => sent.push(m),
        getConnectedPlayerIds: () => ids,
        connectionCount: () => ids.length,
      } as never,
      { code: "ABCD", playerId: "p1", name: "Ana", iconId, accent },
      (id) => ids.push(id),
      () => {},
    );
    return sent.find((m) => m.type === "lobby_state")!;
  }

  it("repassa ícone, cor e limite da sala aos outros jogadores", async () => {
    const lobby = await join("samurai", "red");
    expect(lobby.players?.[0]).toMatchObject({ iconId: "samurai", accent: "red" });
    expect(lobby.maxPlayers).toBe(6);
  });

  it("descarta valores que não são um id", async () => {
    const lobby = await join("<img src=x>", { evil: true });
    expect(lobby.players?.[0].iconId).toBeUndefined();
    expect(lobby.players?.[0].accent).toBeUndefined();
  });
});

describe("sala de espera sem jogador repetido", () => {
  it("conexões repetidas do mesmo jogador viram um assento só", async () => {
    const { buildLobbyPlayers } = await import("./roomHandlers");
    const session = createEmptySession();
    session.playerNames.set("host", "Hulk");
    session.playerNames.set("amigo", "Bia");
    const seats = buildLobbyPlayers(session, ["host", "host", "amigo", "host"]);
    expect(seats.map((p) => p.name)).toEqual(["Hulk", "Bia"]);
  });
});

describe("regras da sala de espera", () => {
  it("só o host muda as regras, todos recebem e a partida começa com elas", async () => {
    const { handleSetRules } = await import("./roomHandlers");
    const store = memoryStorage({ ...playingRoom(), status: "waiting", gameState: null });
    const session = createEmptySession();
    session.playerNames.set("p1", "Ana");
    session.playerNames.set("p2", "Bia");
    const sent: { to: string; msg: { type?: string; rules?: unknown } }[] = [];
    const messenger = createFilteringMessenger(
      (id) => ({ open: true, send: (data) => sent.push({ to: id, msg: JSON.parse(data) }) }),
      () => ["p1", "p2"],
    );
    const rules = { turnSeconds: 30, finalRounds: 1, powersOff: ["king"], tournamentTarget: 100 };

    await handleSetRules(store, session, messenger, "ABCD", "p2", rules);
    expect(session.rules).toBeUndefined();

    await handleSetRules(store, session, messenger, "ABCD", "p1", { ...rules, turnSeconds: 7 });
    expect(session.rules).toBeUndefined();

    await handleSetRules(store, session, messenger, "ABCD", "p1", rules);
    // App antigo que não manda "teams": o servidor completa com o padrão (cada um por si)
    expect(session.rules).toEqual({ ...rules, teams: false });
    const lobbies = sent.filter((s) => s.msg.type === "lobby_state");
    expect(lobbies.map((s) => s.to).sort()).toEqual(["p1", "p2"]);
    expect(lobbies[0]!.msg.rules).toEqual({ ...rules, teams: false });

    await handleStartGame(store, session, messenger, "ABCD", "p1", () => undefined);
    expect(store.room.gameState?.rules).toEqual({ ...rules, teams: false });
    expect(store.room.gameState?.tournament).toMatchObject({ target: 100, match: 1 });
    // Relógio da vez segue a regra (30 s)
    const deadline = store.room.gameState?.turnDeadline ?? 0;
    expect(deadline - Date.now()).toBeLessThanOrEqual(30_000);
    expect(deadline - Date.now()).toBeGreaterThan(25_000);
  });
});
