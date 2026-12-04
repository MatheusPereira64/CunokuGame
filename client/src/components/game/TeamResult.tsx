import type { GameState } from "@shared/schema";
import { teamMembers, teamsActive, teamTotals, type TeamId } from "@shared/teams";
import { useI18n } from "@/contexts/i18n-context";
import { cn } from "@/lib/utils";

/** 2 contra 2: soma de cada dupla no fim da partida, com a vencedora destacada. */
export function TeamResult({ state }: { state: GameState }) {
  const { t } = useI18n();
  if (!teamsActive(state)) return null;
  const totals = teamTotals(state);
  const teams: TeamId[] = [0, 1];
  return (
    <section className="mb-4 grid grid-cols-2 gap-2" aria-label={t("teams.title")}>
      {teams.map((team) => (
        <div
          key={team}
          className={cn(
            "rounded-xl border p-2 text-left",
            state.winningTeam === team ? "border-amber-300 bg-amber-50" : "border-gray-200 bg-gray-50",
          )}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-indigo-900">{t("teams.row", { team: team === 0 ? "A" : "B" })}</span>
            <span className="font-mono text-lg font-bold text-indigo-950">{totals[team]}</span>
          </div>
          <div className="truncate text-xs text-gray-600">{teamMembers(state, team).map((p) => p.name).join(" + ")}</div>
        </div>
      ))}
    </section>
  );
}
