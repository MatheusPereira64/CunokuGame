import { Crown } from "lucide-react";
import type { GameState } from "@shared/schema";
import { tournamentStandings } from "@shared/roomRules";
import { useI18n } from "@/contexts/i18n-context";
import { cn } from "@/lib/utils";

/** Rótulo do botão de jogar de novo dentro de um torneio. */
export function rematchLabelKey(state: Pick<GameState, "tournament">): string {
  if (!state.tournament) return "game.playAgain";
  return state.tournament.championId ? "tournament.newOne" : "tournament.nextMatch";
}

/** Soma do torneio depois desta partida: menor total primeiro, campeão destacado. */
export function TournamentStandings({ state, localPlayerId }: { state: GameState; localPlayerId?: string }) {
  const { t } = useI18n();
  const t1 = state.tournament;
  if (!t1) return null;
  const rows = tournamentStandings(state);
  const champion = rows.find((r) => r.id === t1.championId);
  return (
    <section className="mb-4 rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-left" aria-label={t("tournament.title")}>
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wide text-indigo-800">
        <span>{t("tournament.title")}</span>
        <span className="font-semibold normal-case text-indigo-700/80">
          {t("tournament.progress", { match: String(t1.match), points: String(t1.target) })}
        </span>
      </div>
      {champion && (
        <p className="mb-2 flex items-center gap-1.5 rounded-lg bg-amber-100 px-2 py-1.5 text-sm font-bold text-amber-950">
          <Crown className="h-4 w-4 text-amber-600" aria-hidden="true" />
          {t("tournament.champion", { name: champion.name })}
        </p>
      )}
      <ol className="space-y-0.5">
        {rows.map((r, i) => (
          <li key={r.id} className={cn("flex items-center gap-2 text-sm", r.id === localPlayerId && "font-bold text-indigo-950")}>
            <span className="w-4 text-xs text-indigo-500">{i + 1}.</span>
            <span className="min-w-0 flex-1 truncate">{r.name}</span>
            <span className="font-mono text-xs">
              {r.total}/{t1.target}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
