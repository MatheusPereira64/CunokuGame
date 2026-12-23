import { useCallback, useEffect, useState } from "react";
import { Copy, Crown, Flag, LogOut, Plus, Shield, Users, X } from "lucide-react";
import { Button } from "@/components/Button";
import { Input } from "@/components/ui/input";
import { Avatar } from "@/components/Avatar";
import { useI18n } from "@/contexts/i18n-context";
import { useToast } from "@/hooks/use-toast";
import { moderationErrorKey, reportClubName } from "@/lib/moderation";
import { copyToClipboard } from "@/lib/clipboard";
import { cn } from "@/lib/utils";
import type { ProfileAccent, ProfileIconId } from "@/lib/playerProfile";
import {
  CLUB_ERRORS,
  createClub,
  fetchClubsWeek,
  fetchMyClub,
  joinClub,
  kickClubMember,
  leaveClub,
  type ClubMember,
  type ClubsWeekRow,
  type ClubView,
} from "@/lib/clubs";

function MemberRow({ m, canKick, onKick }: { m: ClubMember; canKick: boolean; onKick: () => void }) {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);
  return (
    <li className={cn("flex items-center gap-2 rounded-xl border bg-white p-2", m.me ? "border-amber-300" : "border-gray-100")}>
      <Avatar name={m.displayName} compact hideLabel iconId={m.iconId as ProfileIconId} accent={m.accent as ProfileAccent} className="shrink-0 scale-75" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1 truncate text-sm font-bold text-indigo-950">
          <span className="truncate">{m.displayName}</span>
          {m.owner && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-label={t("clubs.owner")} />}
        </div>
        <div className="flex items-center gap-1 truncate text-[11px] text-gray-500">
          <span className={cn("h-2 w-2 shrink-0 rounded-full", m.online ? "bg-emerald-500" : "bg-gray-300")} aria-hidden="true" />
          <span className="sr-only">{t(m.online ? "friendsAcc.online" : "friendsAcc.offline")}</span>@{m.nickname}
        </div>
      </div>
      <span className="shrink-0 whitespace-nowrap font-mono text-sm font-bold text-indigo-900">{m.points} pts</span>
      {canKick &&
        (confirming ? (
          <Button size="sm" variant="outline" className="h-7 px-2 text-xs text-red-700" onClick={onKick}>
            {t("clubs.confirmKick")}
          </Button>
        ) : (
          <button
            type="button"
            className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-red-600"
            aria-label={t("clubs.kick", { name: m.displayName })}
            onClick={() => setConfirming(true)}
          >
            <X className="h-4 w-4" />
          </button>
        ))}
    </li>
  );
}

/** Denúncia do nome de um clube: o primeiro toque pede confirmação. */
function ReportClubButton({ name }: { name: string }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [step, setStep] = useState<"idle" | "confirm" | "sent">("idle");
  if (step === "sent") return null;
  const send = () => {
    setStep("sent");
    reportClubName(name)
      .then(() => toast({ title: t("moderation.thanks") }))
      .catch((err) => {
        setStep("idle");
        toast({ title: t(moderationErrorKey(err)), variant: "destructive" });
      });
  };
  return step === "confirm" ? (
    <Button size="sm" variant="outline" className="h-7 px-2 text-xs text-red-700" onClick={send}>
      {t("moderation.report")}
    </Button>
  ) : (
    <button
      type="button"
      className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-red-600"
      aria-label={t("moderation.reportClub", { name })}
      onClick={() => setStep("confirm")}
    >
      <Flag className="h-3.5 w-3.5" />
    </button>
  );
}

function ClubsWeek({ rows }: { rows: ClubsWeekRow[] | null }) {
  const { t } = useI18n();
  return (
    <section>
      <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-indigo-700">{t("clubs.weekTitle")}</h3>
      {rows === null ? (
        <p className="py-3 text-center text-xs text-gray-500">{t("competition.loading")}</p>
      ) : rows.length === 0 ? (
        <p className="rounded-lg bg-gray-50 p-3 text-center text-xs text-gray-600">{t("clubs.weekEmpty")}</p>
      ) : (
        <ol className="space-y-1">
          {rows.map((r) => (
            <li key={r.name} className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm", r.mine ? "bg-amber-50 font-bold ring-1 ring-amber-300" : "bg-gray-50")}>
              <span className="w-5 text-right font-mono text-gray-500">{r.rank}</span>
              <span className="min-w-0 flex-1 truncate">{r.name}</span>
              <span className="flex items-center gap-0.5 text-xs text-gray-500">
                <Users className="h-3 w-3" aria-hidden="true" />
                <span className="sr-only">{t("clubs.membersCount", { count: String(r.members) })}</span>
                {r.members}
              </span>
              <span className="shrink-0 whitespace-nowrap text-right font-mono font-bold text-indigo-900">{r.points} pts</span>
              {!r.mine && <ReportClubButton name={r.name} />}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** Aba do clube: criar ou entrar com código; dentro dele, membros, pontos da semana e ranking de clubes. */
export function ClubTab() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [club, setClub] = useState<ClubView | null | undefined>(undefined);
  const [week, setWeek] = useState<ClubsWeekRow[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const reload = useCallback(() => {
    fetchMyClub()
      .then((r) => {
        setClub(r.club);
        setFailed(null);
      })
      .catch((err) => setFailed(err instanceof Error ? err.message : "error"));
    fetchClubsWeek()
      .then((r) => setWeek(r.rows))
      .catch(() => setWeek([]));
  }, []);

  useEffect(reload, [reload]);

  const run = async (work: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    try {
      await work();
      if (success) toast({ title: success });
      setConfirmLeave(false);
      reload();
    } catch (err) {
      const key = err instanceof Error ? err.message : "";
      toast({ title: t(CLUB_ERRORS[key] ?? "error.generic"), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async (value: string) => {
    const ok = await copyToClipboard(t("clubs.inviteText", { name: club?.name ?? "", code: value }));
    toast({ title: ok ? t("clubs.codeCopied") : t("error.generic") });
  };

  if (failed === "nickname_required") {
    return <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">{t("clubs.error.nickname")}</p>;
  }
  if (failed && club === undefined) return <p className="py-6 text-center text-sm text-gray-600">{t("competition.offline")}</p>;
  if (club === undefined) return <p className="py-6 text-center text-sm text-gray-500">{t("competition.loading")}</p>;

  if (!club) {
    return (
      <div className="space-y-4">
        <p className="text-xs text-gray-600">{t("clubs.intro")}</p>
        <form
          className="space-y-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) void run(() => createClub(name.trim()), t("clubs.created"));
          }}
        >
          <label htmlFor="club-name" className="text-xs font-bold uppercase tracking-wide text-indigo-700">
            {t("clubs.create")}
          </label>
          <div className="flex gap-2">
            <Input id="club-name" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder={t("clubs.namePlaceholder")} className="h-9 text-sm" />
            <Button type="submit" size="sm" className="h-9 shrink-0" isLoading={busy} disabled={name.trim().length < 3}>
              <Plus className="mr-1 h-4 w-4" /> {t("clubs.createButton")}
            </Button>
          </div>
        </form>
        <form
          className="space-y-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim()) void run(() => joinClub(code.trim()), t("clubs.joined"));
          }}
        >
          <label htmlFor="club-code" className="text-xs font-bold uppercase tracking-wide text-indigo-700">
            {t("clubs.join")}
          </label>
          <div className="flex gap-2">
            <Input
              id="club-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
              placeholder="ABC234"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              className="h-9 font-mono text-sm tracking-widest"
            />
            <Button type="submit" size="sm" variant="secondary" className="h-9 shrink-0" isLoading={busy} disabled={code.length !== 6}>
              {t("clubs.joinButton")}
            </Button>
          </div>
        </form>
        <ClubsWeek rows={week} />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {/* O nome quebra em duas linhas no celular em vez de sumir atrás do código */}
            <div className="flex items-start gap-1.5 font-display text-lg font-bold leading-tight text-indigo-950">
              <Shield className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" aria-hidden="true" />
              <span className="min-w-0 break-words">{club.name}</span>
            </div>
            <div className="text-xs text-indigo-900">
              {club.weekRank
                ? t("clubs.weekSummary", { points: String(club.weekPoints), rank: String(club.weekRank) })
                : t("clubs.weekNoPoints")}
            </div>
          </div>
          <Button size="sm" variant="outline" className="h-8 shrink-0 gap-1 font-mono tracking-widest" onClick={() => void copyCode(club.code)} aria-label={t("clubs.copyCode", { code: club.code })}>
            <Copy className="h-3.5 w-3.5" aria-hidden="true" /> {club.code}
          </Button>
        </div>
        <p className="mt-1 text-[11px] text-indigo-900/80">{t("clubs.codeHint")}</p>
      </div>

      <section>
        <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-indigo-700">
          {t("clubs.members", { count: String(club.members.length) })}
        </h3>
        <ul className="space-y-1.5">
          {club.members.map((m) => (
            <MemberRow key={m.nickname} m={m} canKick={club.isOwner && !m.me} onKick={() => void run(() => kickClubMember(m.nickname))} />
          ))}
        </ul>
      </section>

      <ClubsWeek rows={week} />

      {confirmLeave ? (
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="flex-1 text-red-700" isLoading={busy} onClick={() => void run(() => leaveClub(), t("clubs.left"))}>
            {t(club.isOwner && club.members.length > 1 ? "clubs.confirmLeaveOwner" : "clubs.confirmLeave")}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirmLeave(false)}>
            {t("friendsAcc.cancel")}
          </Button>
        </div>
      ) : (
        <Button size="sm" variant="ghost" className="w-full text-gray-600" onClick={() => setConfirmLeave(true)}>
          <LogOut className="mr-1 h-4 w-4" /> {t("clubs.leave")}
        </Button>
      )}
    </div>
  );
}
