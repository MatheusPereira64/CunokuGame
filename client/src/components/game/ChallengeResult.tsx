import { Swords } from "lucide-react";
import { useI18n } from "@/contexts/i18n-context";
import { cn } from "@/lib/utils";

/** Fim de um desafio de amigo: a sua pontuação contra a dele (menos pontos vence). */
export function ChallengeResult({ mine, target }: { mine: number; target: number }) {
  const { t } = useI18n();
  const outcome = mine < target ? "won" : mine === target ? "tied" : "lost";
  return (
    <div
      data-testid="challenge-result"
      className={cn(
        "mb-3 flex items-center gap-2 rounded-lg border p-2 text-left text-sm",
        outcome === "won" ? "border-emerald-300 bg-emerald-50 text-emerald-950" : "border-indigo-200 bg-indigo-50 text-indigo-950",
      )}
    >
      <Swords className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span>
        <span className="block font-bold">{t(`friendChallenge.${outcome}`)}</span>
        <span className="block text-xs">{t("friendChallenge.compare", { mine: String(mine), target: String(target) })}</span>
      </span>
    </div>
  );
}
