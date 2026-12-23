import { RefObject } from "react";
import { powerEnabled } from "@shared/roomRules";
import { useDealProgress } from "@/components/animations/dealStore";
import { useTableHold, visiblePileIndex } from "@/components/animations/tableHold";
import { rememberDrawnSlot } from "@/components/animations/flyingCard";
import { motion, AnimatePresence } from "framer-motion";
import { GameState } from "@shared/schema";
import { PlayingCard } from "@/components/PlayingCard";
import { Button } from "@/components/Button";
import { cn, fit } from "@/lib/utils";
import { useIsCompactGame } from "@/hooks/use-landscape";
import { useI18n } from "@/contexts/i18n-context";
import { hasSpecialAbility } from "./helpers";

interface CenterPileProps {
  gameState: GameState;
  isMyTurn: boolean;
  phase: string | undefined;
  deckRef: RefObject<HTMLDivElement>;
  discardRef: RefObject<HTMLDivElement>;
  onDrawDeck: () => void;
  onDiscardDrawn: () => void;
  onUseAbility: () => void;
}

/** Alvo de toque de 44 px. Empilhados: lado a lado, no celular pequeno, empurrariam as pilhas para baixo dos oponentes. */
const actionButtonClass = "h-11 whitespace-nowrap px-3 text-sm";

export function CenterPile({
  gameState,
  isMyTurn,
  phase,
  deckRef,
  discardRef,
  onDrawDeck,
  onDiscardDrawn,
  onUseAbility,
}: CenterPileProps) {
  const isCompact = useIsCompactGame();
  const { t } = useI18n();
  const dealing = useDealProgress().active;
  // Cartas a caminho da pilha ainda não chegaram: mostra o que estava embaixo
  const pileTop = visiblePileIndex(gameState.discardPile, useTableHold().pileCards);

  const cardClass = fit(isCompact, "w-12 h-[4.25rem]", "w-20 h-28 md:w-24 md:h-36");
  const canDraw = isMyTurn && phase === "draw";
  const labelClass = cn(
    "absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-center font-bold uppercase",
    fit(isCompact, "-top-3.5 text-[8px] tracking-wide", "-top-6 text-[10px] tracking-widest md:text-xs")
  );

  return (
    <div className={cn("flex items-center", fit(isCompact, "gap-2.5", "gap-10"))}>
      {/* Baralho */}
      <div className="relative group" ref={deckRef}>
        {/* Baralho vazio continua clicável na sua vez: a compra embaralha o descarte ou encerra a partida */}
        {gameState.deck.length > 0 || canDraw ? (
          <button
            type="button"
            disabled={!canDraw}
            onClick={onDrawDeck}
            data-own-sound
            aria-label={canDraw ? t("a11y.drawDeck") : t("game.deck")}
            className={cn(
              "relative block rounded-xl border-0 bg-transparent p-0 text-left disabled:opacity-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-yellow-300",
              fit(canDraw, "cursor-pointer", "cursor-default")
            )}
          >
            <div className={cn(labelClass, "z-10", fit(canDraw, "text-yellow-400 animate-pulse", "text-white/50"))}>
              {t("game.deck")}
            </div>
            <PlayingCard
              hidden
              className={cn(
                "transition-all",
                cardClass,
                fit(canDraw, "cursor-pointer ring-2 ring-yellow-400/80 hover:ring-4 hover:scale-105", "opacity-80")
              )}
            />
          </button>
        ) : (
          <div
            className={cn(
              "border-2 border-white/10 rounded-xl flex items-center justify-center opacity-50",
              cardClass
            )}
          >
            <span className={cn("text-white/20", fit(isCompact, "text-[8px]", "text-xs"))}>{t("game.emptyPile")}</span>
          </div>
        )}
      </div>

      {/* Carta comprada — ações ao lado para não invadir a mão */}
      <AnimatePresence>
        {gameState.drawnCard && isMyTurn && (
          <motion.div
            initial={{ scale: 0, y: -30 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ delay: 0.55 }}
            exit={{ scale: 0, opacity: 0, transition: { duration: 0.12 } }}
            className={cn("relative z-20 flex items-center", fit(isCompact, "gap-1", "gap-2"))}
          >
            <div className="relative" data-drawn-card ref={rememberDrawnSlot}>
              {!isCompact && (
                <div className="absolute -top-7 left-0 right-0 text-center font-bold text-yellow-400 drop-shadow-md whitespace-nowrap text-xs">
                  {t("game.drawnCard")}
                </div>
              )}
              <PlayingCard card={gameState.drawnCard} className={cardClass} />
            </div>

            {phase === "action" && (
              <div
                className={cn(
                  "flex min-w-[5.5rem] flex-col items-stretch",
                  fit(isCompact, "gap-1.5", "gap-2")
                )}
              >
                {gameState.forcedReplace && (
                  <div
                    className={cn(
                      "text-yellow-300 text-center font-bold leading-tight",
                      fit(isCompact, "text-[9px] max-w-[5rem]", "text-xs max-w-[7rem]")
                    )}
                  >
                    {t("game.mustReplace")}
                  </div>
                )}
                {!gameState.forcedReplace && hasSpecialAbility(gameState.drawnCard) && powerEnabled(gameState, gameState.drawnCard.rank) && !gameState.drawnFromDiscard && (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={onUseAbility}
                    className={cn(actionButtonClass, "bg-yellow-500 hover:bg-yellow-600 text-black font-bold")}
                  >
                    {gameState.jokerRevealed ? t("game.jokerForce") : isCompact ? t("game.ability") : t("game.useAbility")}
                  </Button>
                )}
                {!gameState.forcedReplace && (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={onDiscardDrawn}
                    className={actionButtonClass}
                  >
                    {gameState.jokerRevealed ? t("game.jokerSkip") : t("game.discard")}
                  </Button>
                )}
                {gameState.drawnFromDiscard && (
                  <div
                    className={cn(
                      "text-orange-400 text-center leading-tight",
                      fit(isCompact, "text-[8px] max-w-[5rem]", "text-[10px] max-w-[7rem]")
                    )}
                  >
                    {t("game.fromDiscardNoAbilityShort")}
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pilha de descarte */}
      <div className="relative" ref={discardRef} data-discard-pile>
        {pileTop >= 0 ? (
          <div className="relative" role="group" aria-label={t("game.discardPile")}>
            <div className={cn(labelClass, "text-white/50")} aria-hidden="true">{isCompact ? t("game.discardPileShort") : t("game.discardPile")}</div>
            {/* Na distribuição o descarte fica de costas e vira quando a última carta chega */}
            <PlayingCard
              card={gameState.discardPile[pileTop]}
              hidden={dealing}
              className={cardClass}
            />
          </div>
        ) : (
          <div
            className={cn(
              "border-2 border-white/10 rounded-xl flex items-center justify-center",
              cardClass
            )}
          >
            <span className={cn("text-white/20", fit(isCompact, "text-[8px]", "text-xs"))}>{t("game.emptyPile")}</span>
          </div>
        )}
      </div>
    </div>
  );
}
