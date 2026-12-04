import { motion } from "framer-motion";
import { RotateCcw, Trophy } from "lucide-react";
import { Button } from "@/components/Button";
import { useI18n } from "@/contexts/i18n-context";
import { cn, fit } from "@/lib/utils";

/**
 * Partida encerrada com o painel de resultado fechado: a mesa continua com um jeito
 * de jogar de novo e de reabrir o resultado.
 */
export function MatchEndBar({
  compact,
  onRematch,
  onShowResult,
  rematchLabel = "game.playAgain",
}: {
  compact: boolean;
  /** Ausente para quem só assiste e no desafio diário */
  onRematch?: () => void;
  onShowResult: () => void;
  /** Texto do botão (torneio: "Próxima partida") */
  rematchLabel?: string;
}) {
  const { t } = useI18n();
  // A posição fica no wrapper: a animação do Framer sobrescreveria o translate de centralizar
  return (
    <div className={cn("pointer-events-none absolute inset-x-0 z-40 flex justify-center", fit(compact, "top-9", "top-16"))}>
    <motion.div
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "pointer-events-auto flex items-center rounded-2xl border border-yellow-500/40 bg-black/75 shadow-2xl backdrop-blur",
        fit(compact, "gap-1.5 p-1.5", "gap-2 p-2"),
      )}
      role="region"
      aria-label={t("game.gameOver")}
    >
      {onRematch && (
        <Button size={compact ? "sm" : "md"} onClick={onRematch}>
          <RotateCcw className="mr-2 h-4 w-4" />
          {t(rematchLabel)}
        </Button>
      )}
      <Button
        size={compact ? "sm" : "md"}
        variant="outline"
        className="border-yellow-500/60 bg-transparent text-yellow-100 hover:bg-white/10"
        onClick={onShowResult}
      >
        <Trophy className="mr-2 h-4 w-4" />
        {t("game.showResult")}
      </Button>
    </motion.div>
    </div>
  );
}
