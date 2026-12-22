import { useEffect, useState } from "react";
import { teamOf } from "@shared/teams";
import { motion } from "framer-motion";
import { GameState, Player, Card } from "@shared/schema";
import { Avatar } from "@/components/Avatar";
import { EmoteBubble } from "./EmotePicker";
import { DeclarerBadge } from "./PlayerSeat";
import { PersonalAlertBubble } from "./seatNotice";
import { useSwapHighlights } from "./swapHighlight";
import { MyHandCard, type HandCardState, type HandLayout } from "./MyHandCard";
import { seatDetail, seatDetailWithTeam } from "./helpers";
import { Button } from "@/components/Button";
import { cn, fit } from "@/lib/utils";
import { useIsCompactGame } from "@/hooks/use-landscape";
import { useI18n } from "@/contexts/i18n-context";
import { loadProfile } from "@/lib/playerProfile";
import { isCardDealt, useDealProgress } from "@/components/animations/dealStore";
import { useOwnPeeks } from "@/lib/ownPeeks";
import { slotKey, useTableHold } from "@/components/animations/tableHold";

interface MyAreaProps {
  gameState: GameState;
  me: Player;
  isMyTurn: boolean;
  phase: string | undefined;
  sendAction: (action: any) => void;
  registerCardPosition: (key: string, el: HTMLElement | null, card?: Card) => void;
  /** Faces reveladas por Rei ou Coringa, por `${playerId}_${cardId}` */
  revealedCards?: Record<string, Card>;
  /** Emote ativo do jogador local */
  emoteId?: string;
}

export function MyArea({ gameState, me, isMyTurn, phase, sendAction, registerCardPosition, revealedCards = {}, emoteId }: MyAreaProps) {
  const deal = useDealProgress();
  const tableHold = useTableHold();
  const isCompact = useIsCompactGame();
  const { t } = useI18n();
  const swapHighlights = useSwapHighlights();
  const [selectedHandIndex, setSelectedHandIndex] = useState<number | null>(null);
  const profile = loadProfile();
  const ownPeeks = useOwnPeeks();
  // A face da própria carta só fica à mostra durante a espiada de 20 s (o fim da partida mostra tudo)
  const seesFace = (card: Card, index: number) => !!me.knownCards[index.toString()] && ownPeeks.has(card.id);

  // Ação livre: fora da vez sempre; na própria vez, só antes de comprar
  const canFreeDiscard =
    !gameState.winnerId &&
    gameState.turnPhase !== "finished" &&
    gameState.discardPile.length > 0 &&
    (!isMyTurn || phase === "draw");

  // Cartas que sei serem iguais à do topo: descartá-las não tem risco
  const topDiscard = gameState.discardPile.at(-1);
  const safeDiscards = canFreeDiscard
    ? me.hand.flatMap((card, index) => (seesFace(card, index) && card.rank === topDiscard?.rank ? [index] : []))
    : [];
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  // Pode trocar a carta comprada por qualquer carta da mão
  const canReplace = isMyTurn && phase === "action" && !!gameState.drawnCard && !gameState.jokerRevealed;
  const isCardSealed = (cardId: string) => !!gameState.sealedCards?.some((s) => s.cardId === cardId);

  const handleCardClick = (cardIndex: number) => {
    // Carta selada não pode ser trocada nem descartada nesta rodada
    if (isCardSealed(me.hand[cardIndex]?.id)) return;

    // Substituição pela carta comprada
    if (isMyTurn && phase === "action" && gameState.drawnCard && !gameState.jokerRevealed) {
      sendAction({ type: "replace_card", handIndex: cardIndex });
      return;
    }

    setSelectedHandIndex(cardIndex === selectedHandIndex ? null : cardIndex);
  };

  // A seleção só vale para a etapa em que foi feita e para a mão daquele momento
  const selectionScope = isMyTurn ? phase : "off-turn";
  useEffect(() => {
    setSelectedHandIndex(null);
  }, [selectionScope, me.hand.length]);

  // Leque quando mão grande
  const useFanOverlap = !isCompact && me.hand.length > 5;
  let layout: HandLayout = "open";
  if (isCompact) layout = "compact";
  else if (useFanOverlap) layout = "fan";

  const handCardState = (card: Card, i: number): HandCardState => {
    const sealed = isCardSealed(card.id);
    const isKnownCard = seesFace(card, i);
    const revealedFace = revealedCards[`${me.id}_${card.id}`];
    const canMatch = !isMyTurn && safeDiscards.includes(i);
    const canQuickDiscard = canFreeDiscard && !sealed;
    const isSafeDiscard = canQuickDiscard && safeDiscards.includes(i);
    const faceDown = sealed || (!isKnownCard && !revealedFace) || tableHold.faces.has(slotKey(me.id, i));
    return {
      index: i,
      card,
      face: revealedFace ?? card,
      hidden: !gameState.winnerId && faceDown,
      sealed,
      selected: selectedHandIndex === i,
      hovered: hoveredIndex === i,
      canMatch,
      canQuickDiscard,
      isSafeDiscard,
      showDiscardButton: canQuickDiscard && (isSafeDiscard || selectedHandIndex === i),
      canReplace,
      dealClass: deal.active && (isCardDealt(deal, me.id, i) ? "deal-pop" : "invisible"),
      heldInvisible: tableHold.slots.has(slotKey(me.id, i)),
      canLift: isMyTurn || canMatch || canQuickDiscard,
      swapHighlight: swapHighlights[card.id],
    };
  };

  return (
    <div
      className={cn(
        "absolute left-0 right-0 flex flex-col items-center z-30 player-hand-zone",
        fit(isCompact, "bottom-0.5", "bottom-3")
      )}
    >
      {/* Minha mão centralizada sob a pilha; ícone e botão Cunoku ficam colados nas pontas */}
      <div
        className={cn(
          "relative rounded-2xl ring-1 transition-all max-w-[78%]",
          fit(isCompact, "px-1 pt-1", "px-2 pt-1.5 pb-0.5"),
          isMyTurn
            ? "bg-yellow-400/10 ring-yellow-400/60 shadow-[0_0_24px_rgba(250,204,21,0.3)]"
            : "ring-transparent"
        )}
      >
      <PersonalAlertBubble className={cn("bottom-full left-1/2 -translate-x-1/2", fit(isCompact, "mb-1.5", "mb-3"))} />
      <div
        className={cn(
          "flex items-end justify-center",
          isCompact
            ? // A folga em cima é para o destaque da carta trocada não ser cortado pela rolagem
              "-mx-1 -mt-3.5 gap-1 overflow-x-auto px-1 pb-0.5 pt-3.5"
            : useFanOverlap
              ? "gap-0"
              : "gap-3"
        )}
      >
        {me.hand.map((card, i) => (
          <MyHandCard
            key={card.id || i}
            c={handCardState(card, i)}
            layout={layout}
            playerId={me.id}
            onClick={() => handleCardClick(i)}
            onHover={(hovering) => setHoveredIndex((prev) => (hovering ? i : prev === i ? null : prev))}
            onDiscard={() => {
              setSelectedHandIndex(null);
              sendAction({ type: "matched_discard", cardIndex: i });
            }}
            registerCardPosition={registerCardPosition}
          />
        ))}
      </div>

      <div className={cn("absolute right-full bottom-0", fit(isCompact, "mr-1", "mr-3"))} data-player-target={me.id}>
        <Avatar name={me.name} detail={seatDetailWithTeam(seatDetail(me, gameState.skipNextTurnIds, t), teamOf(gameState, me.id), t)} isActive={isMyTurn} position="left" compact={isCompact} iconId={profile.iconId} accent={profile.accent} />
        <DeclarerBadge show={!gameState.winnerId && !!gameState.isFinalRound && gameState.finalRoundDeclarerId === me.id} />
        <EmoteBubble emoteId={emoteId} className="right-full top-0 mr-1" />
      </div>

      {isMyTurn && phase === "draw" && gameState.round >= 5 && !gameState.isFinalRound && (
        <div className={cn("absolute left-full bottom-1", fit(isCompact, "ml-1", "ml-3"))}>
          <Button
            variant="destructive"
            className={cn(
              "rounded-full shadow-xl shadow-red-900/50 font-black border-4 border-red-400",
              fit(isCompact, "w-11 h-11 text-[10px] border-2", "w-20 h-20 text-lg")
            )}
            onClick={() => sendAction({ type: "declare_finish" })}
          >
            {isCompact ? t("game.cunokuShort") : t("game.cunoku")}
          </Button>
        </div>
      )}
      </div>

      {/* Indicador de descarte reativo */}
      {!isMyTurn && safeDiscards.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className={cn(
            "absolute left-1/2 -translate-x-1/2 bg-orange-500/90 backdrop-blur rounded-full border-2 border-orange-400",
            fit(isCompact, "-top-8 px-2 py-0.5", "-top-12 px-4 py-2")
          )}
        >
          <span className={cn("text-white font-bold", fit(isCompact, "text-[9px]", "text-sm"))}>
            {isCompact ? t("game.canDiscardMatchShort") : t("game.canDiscardMatch")}
          </span>
        </motion.div>
      )}

    </div>
  );
}
