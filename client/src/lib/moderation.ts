import { api } from "@shared/routes";
import type { GameState } from "@shared/schema";
import type { BlockedPerson, ModerationAction, ReportedTarget, ReportKind } from "@shared/moderationService";
import type { ReportReason } from "@shared/reportReasons";
import { accountCall, accountPost } from "./accountApi";

export type { BlockedPerson, ModerationAction, ReportedTarget, ReportReason };

const routes = api.moderation;
type Ok = { ok: true };

export const reportNickname = (nickname: string, reason: ReportReason) => accountPost<Ok>(routes.report.path, { nickname, reason });
export const reportClubName = (club: string) => accountPost<Ok>(routes.report.path, { club });
export const blockNickname = (nickname: string) => accountPost<Ok>(routes.block.path, { nickname });
export const fetchBlocked = () => accountCall<{ blocked: BlockedPerson[] }>(routes.blocked.path);
export const unblockPlayer = (blockId: number) => accountPost<Ok>(routes.unblock.path, { blockId });
export const fetchReports = () => accountCall<{ targets: ReportedTarget[] }>(routes.reports.path);
export const decideReport = (decision: { action: ModerationAction; kind: ReportKind; targetKey: string }) =>
  accountPost<Ok>(routes.decide.path, decision);

const ERRORS: Record<string, string> = {
  player_not_found: "friendsAcc.error.notFound",
  report_self: "moderation.error.self",
  block_self: "moderation.error.self",
  report_limit: "moderation.error.limit",
  block_limit: "moderation.error.blockLimit",
  admin_account: "moderation.error.admin",
  unauthorized: "rank.sessionExpired",
};

export function moderationErrorKey(err: unknown): string {
  return ERRORS[err instanceof Error ? err.message : ""] ?? "error.generic";
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Troca o nome de quem foi bloqueado, na mesa e nas frases do registro de jogadas.
 * Com mais de um bloqueado, cada um ganha um número: os avisos das jogadas reconhecem a pessoa pelo nome.
 */
export function maskBlocked(state: GameState | null, blocked: ReadonlySet<string>, label: string): GameState | null {
  const targets = state?.players.filter((p) => blocked.has(p.id) && !p.isBot) ?? [];
  if (!state || targets.length === 0) return state;
  const names = new Map(targets.map((p, i) => [p.id, i === 0 ? label : `${label} ${i + 1}`]));
  const rename = (line: string) =>
    targets.reduce((text, p) => text.replace(new RegExp(`(^| )${escapeRegExp(p.name)}(?= |$)`, "g"), (_m, before) => before + names.get(p.id)), line);
  return {
    ...state,
    players: state.players.map((p) => (names.has(p.id) ? { ...p, name: names.get(p.id)! } : p)),
    logs: state.logs.map(rename),
  };
}
