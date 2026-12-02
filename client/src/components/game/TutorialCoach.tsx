import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { GraduationCap } from "lucide-react";
import type { GameState } from "@shared/schema";
import { Button } from "@/components/Button";
import { useI18n } from "@/contexts/i18n-context";
import { cn, fit } from "@/lib/utils";
import { advanceTutorial, TUTORIAL_STEPS } from "@/utils/tutorialGame";
import { markTutorialDone } from "./GameTutorial";

/**
 * Balão do tutorial jogável: diz o que fazer agora e espera a jogada acontecer.
 * Fica no alto da mesa para a mão continuar livre para tocar.
 */
export function TutorialCoach({ gameState, playerId, compact }: { gameState: GameState; playerId: string; compact: boolean }) {
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    setStep((current) => advanceTutorial(current, gameState, playerId));
  }, [gameState, playerId]);

  const close = () => {
    markTutorialDone();
    setOpen(false);
  };

  if (!open || gameState.winnerId) return null;
  const id = TUTORIAL_STEPS[step]!;
  const last = step === TUTORIAL_STEPS.length - 1;

  return (
    <div className={cn("pointer-events-none absolute inset-x-0 z-[55] flex justify-center px-2", fit(compact, "top-9", "top-16"))}>
      <AnimatePresence mode="wait">
        <motion.div
          key={id}
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          role="status"
          aria-live="polite"
          className={cn(
            "pointer-events-auto w-full max-w-md rounded-2xl border border-amber-300/50 bg-[#1a120c]/95 text-amber-50 shadow-2xl",
            fit(compact, "p-2 text-xs", "p-3 text-sm"),
          )}
        >
          <div className="flex items-start gap-2">
            <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] uppercase tracking-widest text-amber-200/70">
                {t("tutorialPlay.label", { step: String(step + 1), total: String(TUTORIAL_STEPS.length) })}
              </div>
              <p className="leading-snug">{t(`tutorialPlay.${id}`)}</p>
            </div>
          </div>
          <div className="mt-2 flex justify-end gap-2">
            {last ? (
              <Button size="sm" onClick={close}>
                {t("tutorialPlay.finish")}
              </Button>
            ) : (
              <button type="button" className="text-xs text-amber-200/70 underline underline-offset-2 hover:text-amber-100" onClick={close}>
                {t("tutorialPlay.skip")}
              </button>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
