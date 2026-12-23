import { describe, expect, it } from "vitest";
import type { Room } from "@shared/schema";
import { QUICK_MATCH_MODE } from "@shared/matchQueue";
import type { ModerationStore, NewReport } from "@shared/moderationService";
import type { IStorage } from "./storage";
import { MemoryCompetitionStore } from "./competitionStore";
import {
  createEmptySession,
  createFilteringMessenger,
  handleBlockPlayer,
  handleJoinMessage,
  handleReportPlayer,
} from "./roomHandlers";

type Sent = Record<string, any>;

function table(gameMode = "multiplayer") {
  const room = { id: 1, code: "ABCD", hostId: "p1", status: "waiting", gameMode, maxPlayers: 4, botCount: 0, gameState: null } as unknown as Room;
  const storage = { getRoom: async () => room } as unknown as IStorage;
  const session = createEmptySession();
  const inbox = new Map<string, Sent[]>();
  const messenger = createFilteringMessenger(
    (id) => ({ open: true, send: (data) => void inbox.get(id)?.push(JSON.parse(data)) }),
    () => Array.from(inbox.keys()),
  );
  const accounts = new MemoryCompetitionStore();
  for (const id of ["ana", "bia", "caio"]) accounts.addAccount(`token-${id}`, { id, displayName: id });
  const reports: NewReport[] = [];
  const blocks: [string, string][] = [];
  const moderation: ModerationStore = {
    report: async (r) => void reports.push(r),
    block: async (me, other) => void blocks.push([me, other]),
    blocksAmong: async (ids) => {
      const out = new Map<string, Set<string>>();
      for (const [me, other] of blocks) if (ids.includes(me) && ids.includes(other)) out.set(me, (out.get(me) ?? new Set()).add(other));
      return out;
    },
  };
  const join = async (playerId: string, name: string, account?: string) => {
    const replies: Sent[] = [];
    await handleJoinMessage(
      storage,
      session,
      messenger,
      { code: "ABCD", playerId, name, rankToken: account && `token-${account}` },
      (id) => void inbox.set(id, []),
      (m) => void replies.push(m as Sent),
      undefined,
      accounts,
      moderation,
    );
    return replies;
  };
  return { session, messenger, moderation, join, inbox, reports, blocks };
}

describe("nome na mesa", () => {
  it("troca o ofensivo por um neutro e mantém os outros", async () => {
    const t = table();
    await t.join("p1", "Ana");
    await t.join("p2xyz", "Filho da Puta");
    expect(Array.from(t.session.playerNames.values())).toEqual(["Ana", "Player p2xy"]);
    // Reconectar sem nome não apaga o que a sala já conhecia
    await t.join("p1", "");
    expect(t.session.playerNames.get("p1")).toBe("Ana");
  });
});

describe("denunciar na mesa", () => {
  it("grava com o nome e a conta que a sala conhece e confirma para quem denunciou", async () => {
    const t = table();
    await t.join("p1", "Ana", "ana");
    await t.join("p2", "Bia", "bia");
    await t.join("p3", "Visita");
    await handleReportPlayer(t.session, t.messenger, t.moderation, "ABCD", "p3", { targetId: "p2", reason: "behavior" });
    await handleReportPlayer(t.session, t.messenger, t.moderation, "ABCD", "p1", { targetId: "p3", reason: "name" });
    expect(t.reports).toEqual([
      { kind: "account", targetKey: "bia", targetName: "Bia", reporterKey: "ABCD:p3", reason: "behavior", roomCode: "ABCD" },
      { kind: "guest", targetKey: "ABCD:p3", targetName: "Visita", reporterKey: "ana", reason: "name", roomCode: "ABCD" },
    ]);
    expect(t.inbox.get("p1")).toContainEqual({ type: "report_result", targetId: "p3", ok: true });
    // O denunciado não recebe nada
    expect(t.inbox.get("p2")!.some((m) => m.type === "report_result")).toBe(false);
  });

  it("ignora alvo inexistente, a si mesmo e motivo inválido; avisa quando não gravou", async () => {
    const t = table();
    await t.join("p1", "Ana");
    await t.join("p2", "Bia");
    const send = (msg: object) => handleReportPlayer(t.session, t.messenger, t.moderation, "ABCD", "p1", msg);
    await send({ targetId: "nao", reason: "name" });
    await send({ targetId: "p1", reason: "name" });
    await send({ targetId: "p2", reason: "x" });
    expect(t.reports).toEqual([]);
    t.moderation.report = async () => {
      throw new Error("sem banco");
    };
    await send({ targetId: "p2", reason: "name" });
    expect(t.inbox.get("p1")!.at(-1)).toEqual({ type: "report_result", targetId: "p2", ok: false });
  });
});

describe("bloquear na mesa", () => {
  it("guarda só entre contas e avisa quem bloqueou na próxima vez que se encontram", async () => {
    const t = table(QUICK_MATCH_MODE);
    await t.join("p1", "Ana", "ana");
    await t.join("p2", "Bia", "bia");
    await t.join("p3", "Visita");
    await handleBlockPlayer(t.session, t.moderation, "p1", "p3");
    await handleBlockPlayer(t.session, t.moderation, "p1", "p2");
    expect(t.blocks).toEqual([["ana", "bia"]]);
    await t.join("p2", "Bia", "bia");
    expect(t.inbox.get("p1")).toContainEqual({ type: "muted_players", ids: ["p2"] });
    expect(t.inbox.get("p2")!.some((m) => m.type === "muted_players")).toBe(false);
  });

  it("quem o dono da sala bloqueou não entra, sem saber o motivo", async () => {
    const t = table();
    t.blocks.push(["ana", "bia"]);
    await t.join("p1", "Ana", "ana");
    expect(await t.join("p2", "Bia", "bia")).toEqual([{ type: "error", message: "Room not found" }]);
    expect(t.session.playerNames.has("p2")).toBe(false);
    expect(await t.join("p3", "Caio", "caio")).toEqual([]);
  });
});
