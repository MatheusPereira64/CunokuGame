import { DurableObject } from "cloudflare:workers";
import type { GameState, Room } from "../../shared/schema";
import type { IStorage } from "../../server/storage";
import {
  createEmptySession,
  createFilteringMessenger,
  deserializeBots,
  executeBotTurn,
  handleEmote,
  handleJoinMessage,
  handleWatchMessage,
  handlePlayerAction,
  handlePlayerDisconnect,
  handleRematch,
  handleSetRules,
  handleStartGame,
  resolveDisconnectedTurn,
  resolveTimedOutTurn,
  serializeBots,
  type PlayerLook,
  type RoomSessionData,
} from "../../server/roomHandlers";
import { createCompetitionStore, createStorage } from "./storage";
import { WS_REPLACED_CODE } from "../../shared/roomCode";
import { createDb, ensureSchema } from "./db";
import { notifyAccount, pushConfigFromEnv } from "../../shared/push/pushStore";
import { maybeTurnPush } from "../../shared/push/notices";
import { DoBackedStorage, LatestStateWriter } from "./doBackedStorage";
import type { Env } from "./env";
import type { RoomRules } from "../../shared/roomRules";

type Attachment = {
  playerId: string | null;
  roomCode: string;
  /** Só assiste: recebe os broadcasts, mas não é jogador */
  spectator?: boolean;
};

/**
 * Um Durable Object por código de sala: WebSockets + bots (alarms).
 */
export class RoomDurableObject extends DurableObject<Env> {
  private session: RoomSessionData = createEmptySession();
  private sessionLoaded = false;
  private roomCode = "";
  private readonly backupWriter = new LatestStateWriter(
    (code, state) => createStorage(this.env).updateGameState(code, state),
    (work) => this.ctx.waitUntil(work),
  );

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Responde ao ping do cliente sem acordar o objeto: só serve para saber se a conexão está viva
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  private storage(): IStorage {
    return new DoBackedStorage(
      createStorage(this.env),
      {
        get: () => this.ctx.storage.get<Room>("room"),
        put: (room) => this.ctx.storage.put("room", room),
      },
      this.backupWriter,
    );
  }

  private async loadSession(): Promise<void> {
    if (this.sessionLoaded) return;
    const stored = await this.ctx.storage.get<{
      names: [string, string][];
      bots: { id: string; name: string; difficulty: "easy" | "medium" | "hard" }[];
      roomCode?: string;
      rankPlayerIds?: [string, string][];
      looks?: [string, PlayerLook][];
      rules?: RoomRules;
    }>("session");
    if (stored) {
      this.session = {
        ...createEmptySession(),
        playerNames: new Map(stored.names),
        playerLooks: new Map(stored.looks || []),
        bots: deserializeBots(stored.bots || []),
        rankPlayerIds: new Map(stored.rankPlayerIds || []),
        ...(stored.rules ? { rules: stored.rules } : {}),
      };
      if (stored.roomCode) this.roomCode = stored.roomCode;
    }
    this.sessionLoaded = true;
  }

  private async saveSession(): Promise<void> {
    await this.ctx.storage.put("session", {
      names: Array.from(this.session.playerNames.entries()),
      looks: Array.from(this.session.playerLooks.entries()),
      bots: serializeBots(this.session.bots),
      roomCode: this.roomCode,
      rankPlayerIds: Array.from(this.session.rankPlayerIds.entries()),
      rules: this.session.rules,
    });
  }

  private playerIdFor(ws: WebSocket): string | null {
    const att = ws.deserializeAttachment() as Attachment | null;
    return att?.playerId ?? null;
  }

  private setAttachment(ws: WebSocket, patch: Partial<Attachment>): void {
    const prev = (ws.deserializeAttachment() as Attachment | null) || {
      playerId: null,
      roomCode: this.roomCode,
    };
    ws.serializeAttachment({ ...prev, ...patch });
  }

  /**
   * O celular reconecta abandonando o socket antigo; com a rede caída o servidor nunca sabe
   * que ele morreu, e o jogador aparecia repetido na sala. A conexão nova encerra as antigas.
   */
  private closeOlderSockets(current: WebSocket, playerId: string): void {
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === current || this.playerIdFor(ws) !== playerId) continue;
      this.setAttachment(ws, { playerId: null });
      try {
        ws.close(WS_REPLACED_CODE, "replaced");
      } catch {
        /* já fechado */
      }
    }
  }

  private connectedIds(except?: WebSocket): string[] {
    // Um jogador conta uma vez, mesmo que um socket antigo dele ainda não tenha fechado
    const ids: string[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      if (except && ws === except) continue;
      const id = this.playerIdFor(ws);
      if (id && !ids.includes(id)) ids.push(id);
    }
    return ids;
  }

  private makeMessenger() {
    return createFilteringMessenger(
      (playerId) => {
        for (const ws of this.ctx.getWebSockets()) {
          if (this.playerIdFor(ws) === playerId) {
            return {
              open: true,
              send: (data) => {
                try {
                  ws.send(data);
                } catch {
                  /* ignore */
                }
              },
            };
          }
        }
        return undefined;
      },
      () => this.connectedIds(),
      () => this.spectatorSockets(),
      (state, ids) => this.turnPush(state, ids),
    );
  }

  /** A vez caiu em quem está com o app fechado: push para os aparelhos da conta dele. */
  private turnPush(state: GameState, connectedIds: string[]) {
    if (!this.roomCode) return;
    const sending = maybeTurnPush(this.session, this.roomCode, state, connectedIds, async (accountId, notice) => {
      const config = pushConfigFromEnv(this.env);
      if (!config.vapid && !config.fcm) return;
      const db = createDb(this.env);
      if (!db) return;
      await ensureSchema(db);
      await notifyAccount(db, config, accountId, notice);
    });
    if (sending) this.ctx.waitUntil(sending);
  }

  /** Quem só assiste: socket sem playerId, marcado como espectador. */
  private spectatorSockets() {
    return this.ctx
      .getWebSockets()
      .filter((ws) => (ws.deserializeAttachment() as Attachment | null)?.spectator)
      .map((ws) => ({
        open: true,
        send: (data: string) => {
          try {
            ws.send(data);
          } catch {
            /* ignore */
          }
        },
      }));
  }

  private scheduleBot(_roomCode: string, state: GameState): void {
    void this.armAlarm(state);
  }

  private async armAlarm(state: GameState): Promise<void> {
    const current = state.players[state.currentPlayerIndex];
    const playing = !state.winnerId && state.turnPhase !== "finished" && state.turnPhase !== "waiting";
    if (playing && current?.isBot) {
      this.makeMessenger().broadcast({ type: "bot_thinking", botName: current.name });
      await this.ctx.storage.put("alarmKind", "bot");
      await this.ctx.storage.setAlarm(Date.now() + 3000);
      return;
    }
    if (state.reconnectDeadline && state.reconnectPlayerId) {
      await this.ctx.storage.put("alarmKind", "disconnect");
      await this.ctx.storage.setAlarm(Math.max(Date.now() + 50, state.reconnectDeadline));
      return;
    }
    if (playing && state.turnDeadline) {
      await this.ctx.storage.put("alarmKind", "turn");
      await this.ctx.storage.setAlarm(Math.max(Date.now() + 50, state.turnDeadline));
      return;
    }
    await this.ctx.storage.delete("alarmKind");
    await this.ctx.storage.deleteAlarm();
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Seed da sala após POST /api/rooms (API → DO)
    if (request.method === "POST" && url.pathname.endsWith("/init")) {
      const body = (await request.json()) as { room: Room };
      if (body?.room) {
        this.roomCode = body.room.code;
        await this.ctx.storage.put("room", body.room);
        await this.loadSession();
        await this.saveSession();
      }
      return new Response("ok");
    }

    const code =
      url.searchParams.get("code") ||
      url.pathname.split("/").filter(Boolean).pop() ||
      "";

    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }

    if (!code || code === "ws") {
      return new Response("Missing room code", { status: 400 });
    }

    await this.loadSession();
    this.roomCode = code.toUpperCase();
    await this.saveSession();

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId: null, roomCode: this.roomCode } satisfies Attachment);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    await this.loadSession();
    const text = typeof message === "string" ? message : new TextDecoder().decode(message);

    try {
      const msg = JSON.parse(text);
      const storage = this.storage();
      const messenger = this.makeMessenger();

      if (msg.type === "watch") {
        this.roomCode = String(msg.code || "").toUpperCase();
        const ok = await handleWatchMessage(storage, this.session, messenger, this.roomCode, (m) => {
          try {
            ws.send(JSON.stringify(m));
          } catch {
            /* ignore */
          }
        });
        if (ok) this.setAttachment(ws, { playerId: null, roomCode: this.roomCode, spectator: true });
        return;
      }

      if (msg.type === "join") {
        const { code, playerId, name, rankToken, iconId, accent } = msg;
        this.roomCode = String(code).toUpperCase();
        await handleJoinMessage(
          storage,
          this.session,
          messenger,
          { code: this.roomCode, playerId, name, rankToken, iconId, accent },
          (id) => {
            this.setAttachment(ws, { playerId: id, roomCode: this.roomCode });
            this.closeOlderSockets(ws, id);
          },
            (m) => {
            try {
              ws.send(JSON.stringify(m));
            } catch {
              /* ignore */
            }
          },
          (c, s) => this.scheduleBot(c, s),
          createCompetitionStore(this.env),
        );
        await this.saveSession();
        return;
      }

      const att = ws.deserializeAttachment() as Attachment | null;
      const roomCode = att?.roomCode || this.roomCode;
      const playerId = att?.playerId;

      if (msg.type === "start_game") {
        if (!playerId) {
          ws.send(
            JSON.stringify({
              type: "error",
              message: "No room associated with connection. Please reconnect.",
            }),
          );
          return;
        }
        await handleStartGame(
          storage,
          this.session,
          messenger,
          roomCode,
          playerId,
          (c, s) => this.scheduleBot(c, s),
        );
        await this.saveSession();
        return;
      }

      if (msg.type === "set_rules") {
        if (!playerId || !roomCode) return;
        await handleSetRules(storage, this.session, messenger, roomCode, playerId, msg.rules);
        await this.saveSession();
        return;
      }

      if (msg.type === "rematch") {
        if (!playerId) return;
        await handleRematch(storage, messenger, roomCode, playerId, (c, s) => this.scheduleBot(c, s));
        await this.saveSession();
        return;
      }

      if (msg.type === "player_action") {
        if (!playerId || !roomCode) return;
        await handlePlayerAction(
          storage,
          messenger,
          roomCode,
          playerId,
          msg.action,
          (c, s) => this.scheduleBot(c, s),
          this.session,
          createCompetitionStore(this.env),
        );
        await this.saveSession();
        return;
      }

      if (msg.type === "emote") {
        if (!playerId) return;
        handleEmote(this.session, messenger, playerId, msg.emoteId);
      }
    } catch (e) {
      console.error("RoomDO message error", e);
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    await this.loadSession();
    const playerId = this.playerIdFor(ws);
    if (!playerId || !this.roomCode) return;
    if (this.connectedIds(ws).includes(playerId)) return;
    const messenger = createFilteringMessenger(
      (id) => {
        for (const sock of this.ctx.getWebSockets()) {
          if (sock === ws) continue;
          if (this.playerIdFor(sock) === id) {
            return {
              open: true,
              send: (data: string) => {
                try {
                  sock.send(data);
                } catch {
                  /* ignore */
                }
              },
            };
          }
        }
        return undefined;
      },
      () => this.connectedIds(ws),
      undefined,
      (state, ids) => this.turnPush(state, ids),
    );
    await handlePlayerDisconnect(
      this.storage(),
      messenger,
      this.roomCode,
      playerId,
      (c, s) => this.scheduleBot(c, s),
    );
    await this.saveSession();
  }

  async alarm(): Promise<void> {
    await this.loadSession();
    if (!this.roomCode) return;
    const kind = await this.ctx.storage.get<string>("alarmKind");
    await this.ctx.storage.delete("alarmKind");
    if (kind === "disconnect") {
      const room = await this.storage().getRoom(this.roomCode);
      const playerId = room?.gameState?.reconnectPlayerId;
      if (playerId) {
        const next = await resolveDisconnectedTurn(
          this.storage(),
          this.makeMessenger(),
          this.roomCode,
          playerId,
        );
        if (next) this.scheduleBot(this.roomCode, next);
      }
      await this.saveSession();
      return;
    }
    if (kind === "turn") {
      const next = await resolveTimedOutTurn(this.storage(), this.makeMessenger(), this.roomCode);
      if (next) this.scheduleBot(this.roomCode, next);
      await this.saveSession();
      return;
    }
    if (kind != null && kind !== "bot") return;
    await executeBotTurn(
      this.storage(),
      this.session,
      this.makeMessenger(),
      this.roomCode,
      (c, s) => this.scheduleBot(c, s),
      createCompetitionStore(this.env),
    );
    await this.saveSession();
  }
}
