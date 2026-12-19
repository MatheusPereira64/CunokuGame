import type { ReactNode } from "react";
import { CalendarCheck, Check } from "lucide-react";
import { challengesForWeek, CHALLENGE_TARGETS, WEEKLY_FEATS, type ChallengeId } from "@shared/weeklyChallenges";
import { FEAT_REWARDS } from "@shared/matchFeats";
import { getEmoteEmoji } from "@shared/emotes";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/Button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useI18n } from "@/contexts/i18n-context";
import { useWeekly } from "@/lib/weekly";
import { cn } from "@/lib/utils";

/** Desafios da semana com o progresso, e quanto falta para o próximo prêmio. */
export function WeeklyChallenges({ showTitle = true }: { showTitle?: boolean }) {
  const { t } = useI18n();
  const weekly = useWeekly();
  const ids = challengesForWeek(weekly.week);
  const nextPrize = WEEKLY_FEATS.find((f) => weekly.totalDone < f.completed);

  return (
    <div className="space-y-1.5">
      {showTitle && (
        <Label className="flex items-center gap-1.5">
          <CalendarCheck className="h-4 w-4" aria-hidden="true" /> {t("weekly.title")}
        </Label>
      )}
      <ul className="space-y-1.5">
        {ids.map((id) => {
          const done = weekly.done.includes(id);
          const value = weekly.progress[id] ?? 0;
          const target = CHALLENGE_TARGETS[id];
          return (
            <li key={id} className={cn("rounded-lg border p-2", done ? "border-emerald-300 bg-emerald-50" : "border-gray-200 bg-white")}>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-gray-900">{t(`weekly.${id}`, { count: String(target) })}</span>
                {done ? <Check className="h-4 w-4 text-emerald-600" aria-label={t("weekly.done")} /> : <span className="font-mono text-gray-500">{value}/{target}</span>}
              </div>
              {!done && (
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100">
                  <div className="h-full rounded-full bg-indigo-500" style={{ width: `${(value / target) * 100}%` }} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-[11px] text-gray-600">
        {nextPrize
          ? t("weekly.nextPrize", {
              left: String(nextPrize.completed - weekly.totalDone),
              prize: FEAT_REWARDS[nextPrize.feat].map((r) => (r.type === "emote" ? getEmoteEmoji(r.id) ?? "" : t(`theme.${r.id}`))).join(" + "),
            })
          : t("weekly.allPrizes")}
      </p>
    </div>
  );
}

/** Atalho com ícone próprio para ver os desafios da semana sem sair da mesa. */
export function WeeklyChallengesButton({ trigger }: { trigger?: ReactNode } = {}) {
  const { t } = useI18n();
  return (
    <Dialog>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="ghost" size="icon" className="relative" aria-label={t("weekly.title")}>
            <CalendarCheck className="h-5 w-5" />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-2xl p-4 sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("weekly.title")}</DialogTitle>
        </DialogHeader>
        <WeeklyChallenges showTitle={false} />
      </DialogContent>
    </Dialog>
  );
}

/** Lista curta no fim de jogo: desafios completados nesta partida. */
export function WeeklyCompleted({ ids }: { ids: readonly ChallengeId[] }) {
  const { t } = useI18n();
  if (ids.length === 0) return null;
  return (
    <div className="mb-3 space-y-1">
      {ids.map((id) => (
        <div key={id} className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-2 text-left text-sm text-emerald-950">
          <CalendarCheck className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{t("weekly.completed", { challenge: t(`weekly.${id}`, { count: String(CHALLENGE_TARGETS[id]) }) })}</span>
        </div>
      ))}
    </div>
  );
}
