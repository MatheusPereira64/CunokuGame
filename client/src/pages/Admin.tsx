import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Bot, RefreshCw, User } from "lucide-react";
import { UsagePanel } from "@/components/UsagePanel";
import { useI18n } from "@/contexts/i18n-context";
import { isRankLoggedIn } from "@/lib/rankAuth";
import { decideReport, fetchReports, moderationErrorKey, type ModerationAction, type ReportedTarget } from "@/lib/moderation";
import { cn } from "@/lib/utils";
import {
  fetchAdminAccounts,
  fetchAdminCheck,
  fetchAdminOverview,
  fetchAdminRooms,
  timeAgo,
  type AccountSort,
  type AdminOverview,
} from "@/lib/admin";

type Tab = "overview" | "reports" | "accounts" | "rooms";
const TABS: Tab[] = ["overview", "reports", "accounts", "rooms"];
const SORTS: AccountSort[] = ["new", "games", "seen"];

/** Painel só para quem cuida do jogo: números, contas e salas abertas. */
export default function Admin() {
  const { t } = useI18n();
  const loggedIn = isRankLoggedIn();
  const check = useQuery({ queryKey: ["admin", "check"], queryFn: fetchAdminCheck, enabled: loggedIn, retry: false });

  return (
    <div className="flex min-h-[100dvh] items-start justify-center px-4 pb-10 pt-6">
      <div className="w-full max-w-3xl">
        <Link href="/" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-800 hover:underline">
          <ArrowLeft className="h-4 w-4" /> {t("profilePage.play")}
        </Link>
        <div className="overflow-hidden rounded-2xl border border-indigo-200 bg-white p-4 shadow-xl sm:p-5">
          <h1 className="mb-3 font-display text-2xl text-indigo-900">{t("admin.title")}</h1>
          {!loggedIn && <Notice text={t("admin.login")} />}
          {loggedIn && check.isLoading && <Notice text={t("competition.loading")} />}
          {loggedIn && check.isError && <Notice text={t("admin.error")} />}
          {check.data && !check.data.admin && <NotAdmin playerId={check.data.playerId} />}
          {check.data?.admin && <AdminBody />}
        </div>
      </div>
    </div>
  );
}

function Notice({ text }: { text: string }) {
  return <p className="py-10 text-center text-gray-600">{text}</p>;
}

/** Quem não é admin vê o próprio ID, para poder liberar a conta no servidor. */
function NotAdmin({ playerId }: { playerId: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-3 py-4 text-sm text-gray-700" data-testid="admin-forbidden">
      <p className="font-semibold text-gray-900">{t("admin.forbidden")}</p>
      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-gray-50 p-3">
        <span className="text-gray-500">{t("admin.yourId")}</span>
        <code className="break-all font-mono text-indigo-900">{playerId}</code>
        <button
          type="button"
          className="rounded-full bg-indigo-600 px-3 py-1 text-xs font-bold text-white hover:bg-indigo-700"
          onClick={() => {
            void navigator.clipboard?.writeText(playerId).then(() => setCopied(true));
          }}
        >
          {copied ? t("admin.copied") : t("admin.copy")}
        </button>
      </div>
      <p className="text-xs text-gray-500">{t("admin.howTo")}</p>
    </div>
  );
}

function AdminBody() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>("overview");
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-1" role="tablist">
        {TABS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "rounded-full px-3 py-1 text-sm font-bold",
              tab === id ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200",
            )}
          >
            {t(`admin.tab.${id}`)}
          </button>
        ))}
      </div>
      {tab === "overview" && <OverviewTab />}
      {tab === "reports" && <ReportsTab />}
      {tab === "accounts" && <AccountsTab />}
      {tab === "rooms" && <RoomsTab />}
    </div>
  );
}

function RefreshButton({ onClick, busy }: { onClick: () => void; busy: boolean }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-3 py-1 text-xs font-bold text-gray-700 hover:bg-gray-200"
    >
      <RefreshCw className={cn("h-3.5 w-3.5", busy && "animate-spin")} /> {t("admin.refresh")}
    </button>
  );
}

function overviewTiles(data: AdminOverview): [string, number][] {
  return [
    ["admin.accounts", data.accounts.total],
    ["admin.newWeek", data.accounts.newThisWeek],
    ["admin.seenWeek", data.accounts.seenThisWeek],
    ["admin.online", data.accounts.onlineNow],
    ["admin.withNickname", data.accounts.withNickname],
    ["admin.withEmail", data.accounts.withEmail],
    ["admin.roomsWaiting", data.rooms.waiting],
    ["admin.roomsPlaying", data.rooms.playing],
    ["admin.games30", data.metrics.totals["games"] ?? 0],
    ["admin.push", data.pushDevices],
    ["admin.clubs", data.clubs],
    ["admin.reports", data.reports],
  ];
}

function OverviewTab() {
  const { t } = useI18n();
  const overview = useQuery({ queryKey: ["admin", "overview"], queryFn: fetchAdminOverview });
  if (overview.isLoading) return <Notice text={t("competition.loading")} />;
  if (!overview.data) return <Notice text={t("admin.error")} />;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Link href="/estatisticas" className="text-sm font-semibold text-indigo-700 hover:underline">
          {t("admin.fullStats")}
        </Link>
        <RefreshButton onClick={() => void overview.refetch()} busy={overview.isFetching} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {overviewTiles(overview.data).map(([key, value]) => (
          <div key={key} className="rounded-xl bg-gray-50 p-3 text-center">
            <div className="text-[11px] text-gray-500">{t(key)}</div>
            <div className="font-mono text-2xl font-bold text-indigo-900">{value}</div>
          </div>
        ))}
      </div>
      <UsagePanel usage={overview.data.usage} />
    </div>
  );
}

function AccountsTab() {
  const { t, language } = useI18n();
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<AccountSort>("new");
  // Espera parar de digitar antes de buscar
  useEffect(() => {
    const id = window.setTimeout(() => setQuery(input.trim()), 300);
    return () => window.clearTimeout(id);
  }, [input]);
  const accounts = useQuery({ queryKey: ["admin", "accounts", query, sort], queryFn: () => fetchAdminAccounts(query, sort) });
  const rows = accounts.data?.accounts ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t("admin.search")}
          aria-label={t("admin.search")}
          className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
        />
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as AccountSort)}
          aria-label={t("admin.sortBy")}
          className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
        >
          {SORTS.map((s) => (
            <option key={s} value={s}>
              {t(`admin.sort.${s}`)}
            </option>
          ))}
        </select>
      </div>
      {accounts.isLoading && <Notice text={t("competition.loading")} />}
      {accounts.isError && <Notice text={t("admin.error")} />}
      {accounts.data && rows.length === 0 && <Notice text={t("admin.noAccounts")} />}
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-gray-500">
              <tr>
                <th className="py-1 pr-2 font-semibold">{t("admin.col.account")}</th>
                <th className="py-1 pr-2 text-right font-semibold">{t("admin.col.games")}</th>
                <th className="py-1 pr-2 text-right font-semibold">{t("admin.col.wins")}</th>
                <th className="py-1 pr-2 font-semibold">{t("admin.col.created")}</th>
                <th className="py-1 font-semibold">{t("admin.col.seen")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-gray-100">
                  <td className="py-1.5 pr-2">
                    <div className="font-semibold text-gray-900">{row.displayName || "—"}</div>
                    <div className="text-xs text-gray-500">
                      {row.nickname ? `@${row.nickname}` : t("admin.noNickname")}
                      {row.hasEmail && ` · ${t("admin.emailLinked")}`}
                      {row.suspended && <SuspendedTag id={row.id} />}
                    </div>
                  </td>
                  <td className="py-1.5 pr-2 text-right font-mono">{row.gamesPlayed}</td>
                  <td className="py-1.5 pr-2 text-right font-mono">{row.wins}</td>
                  <td className="py-1.5 pr-2 text-xs text-gray-600">{timeAgo(row.createdAt, language) ?? "—"}</td>
                  <td className="py-1.5 text-xs text-gray-600">{timeAgo(row.lastSeen, language) ?? t("admin.never")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** A conta suspensa sai da lista de denúncias; é daqui que ela volta. */
function SuspendedTag({ id }: { id: string }) {
  const { t } = useI18n();
  const client = useQueryClient();
  const [failed, setFailed] = useState(false);
  const undo = () =>
    decideReport({ action: "unsuspend", kind: "account", targetKey: id })
      .then(() => client.invalidateQueries({ queryKey: ["admin"] }))
      .catch(() => setFailed(true));
  return (
    <span className="font-bold text-red-700">
      {" · "}
      {t("admin.suspendedTag")}{" "}
      <button type="button" className="text-indigo-700 underline underline-offset-2" onClick={() => void undo()}>
        {t(failed ? "admin.error" : "admin.report.unsuspend")}
      </button>
    </span>
  );
}

function RoomsTab() {
  const { t, language } = useI18n();
  const rooms = useQuery({ queryKey: ["admin", "rooms"], queryFn: fetchAdminRooms, refetchInterval: 30_000 });
  const list = rooms.data?.rooms ?? [];
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <RefreshButton onClick={() => void rooms.refetch()} busy={rooms.isFetching} />
      </div>
      {rooms.isLoading && <Notice text={t("competition.loading")} />}
      {rooms.isError && <Notice text={t("admin.error")} />}
      {rooms.data && list.length === 0 && <Notice text={t("admin.noRooms")} />}
      <ul className="space-y-2">
        {list.map((room) => (
          <li key={room.code} className="rounded-xl border border-gray-200 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-lg font-bold text-indigo-900">{room.code}</span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-bold",
                  room.status === "playing" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800",
                )}
              >
                {room.status === "playing" ? t("admin.room.playing", { round: String(room.round ?? 1) }) : t("admin.room.waiting")}
              </span>
            </div>
            <div className="mt-1 text-xs text-gray-500">
              {room.mode} · {timeAgo(room.createdAt, language) ?? "—"}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {room.players.map((p, i) => (
                <span key={`${p.name}-${i}`} className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-800">
                  {p.isBot ? <Bot className="h-3 w-3" aria-label={t("admin.bot")} /> : <User className="h-3 w-3" />}
                  {p.name}
                </span>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** O que dá para fazer com cada alvo; convidado não tem conta, então só dá para encerrar. */
function reportActions(target: ReportedTarget): ModerationAction[] {
  if (target.kind === "guest" || target.currentName === null) return ["dismiss"];
  if (target.kind === "club") return ["dismiss", "reset_name"];
  return ["dismiss", "reset_name", target.suspended ? "unsuspend" : "suspend"];
}

function ReportCard({ target, onDone }: { target: ReportedTarget; onDone: () => void }) {
  const { t, language } = useI18n();
  const [confirming, setConfirming] = useState<ModerationAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const decide = async (action: ModerationAction) => {
    if (confirming !== action) return setConfirming(action);
    setBusy(true);
    setError(null);
    try {
      await decideReport({ action, kind: target.kind, targetKey: target.targetKey });
      onDone();
    } catch (err) {
      setError(moderationErrorKey(err));
    } finally {
      setBusy(false);
      setConfirming(null);
    }
  };

  const name = target.kind === "guest" ? target.reportedName : target.currentName ?? target.reportedName;
  return (
    <li className="rounded-xl border border-gray-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 break-words font-bold text-gray-900">
          {name || "—"} {target.nickname && <span className="font-normal text-gray-500">@{target.nickname}</span>}
        </span>
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
          {t(`admin.report.${target.kind}`)} · {target.count}
        </span>
      </div>
      <p className="mt-1 text-xs text-gray-600">
        {Object.entries(target.reasons).map(([reason, n]) => `${t(`moderation.reason.${reason}`)} (${n})`).join(" · ")}
        {" · "}
        {timeAgo(target.lastAt, language) ?? "—"}
      </p>
      {target.reportedName !== name && <p className="text-xs text-gray-600">{t("admin.report.was", { name: target.reportedName })}</p>}
      {target.kind !== "guest" && target.currentName === null && <p className="text-xs text-gray-600">{t("admin.report.gone")}</p>}
      {target.suspended && <p className="text-xs font-bold text-red-700">{t("admin.report.suspended")}</p>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {reportActions(target).map((action) => (
          <button
            key={action}
            type="button"
            disabled={busy}
            onClick={() => void decide(action)}
            className={cn(
              "min-h-11 rounded-lg px-3 text-xs font-bold disabled:opacity-50",
              confirming === action ? "bg-red-700 text-white" : "bg-gray-100 text-gray-800 hover:bg-gray-200",
            )}
          >
            {t(`admin.report.${confirming === action ? "confirm" : action}`)}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-red-700">{t(error)}</p>}
    </li>
  );
}

function ReportsTab() {
  const { t } = useI18n();
  const client = useQueryClient();
  const reports = useQuery({ queryKey: ["admin", "reports"], queryFn: fetchReports });
  const targets = reports.data?.targets ?? [];
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <RefreshButton onClick={() => void reports.refetch()} busy={reports.isFetching} />
      </div>
      {reports.isLoading && <Notice text={t("competition.loading")} />}
      {reports.isError && <Notice text={t("admin.error")} />}
      {reports.data && targets.length === 0 && <Notice text={t("admin.noReports")} />}
      <ul className="space-y-2">
        {targets.map((target) => (
          <ReportCard
            key={`${target.kind}:${target.targetKey}`}
            target={target}
            onDone={() => void client.invalidateQueries({ queryKey: ["admin"] })}
          />
        ))}
      </ul>
    </div>
  );
}
