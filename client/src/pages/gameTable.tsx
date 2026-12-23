import { ReactNode, RefObject, useEffect, useState } from "react";
import type { ChallengeId } from "@shared/weeklyChallenges";
import { teamOf } from "@shared/teams";
import { rematchLabelKey } from "@/components/game/TournamentStandings";
import { rulesOf, type RoomRules } from "@shared/roomRules";
import { GameState, Card, Player, GameAction, MatchReward } from "@shared/schema";
import type { TableSignal } from "@shared/emotes";
import { PlayingCard } from "@/components/PlayingCard";
import { Button } from "@/components/Button";
import { motion, AnimatePresence } from "framer-motion";
import { AnimationRenderer, CunokuCallOverlay } from "@/components/animations";
import { PersonalAlertContext, SeatNoticeContext, type PersonalAlert, type SeatNotice } from "@/components/game/seatNotice";
import { ArrowLeft, Copy } from "lucide-react";
import { cn, COMPACT_ICON_BUTTON, COMPACT_ICON_GROUP } from "@/lib/utils";
import { VolumeControl } from "@/components/VolumeControl";
import { TableThemeButton } from "@/components/TableThemePicker";
import { SettingsButton } from "@/components/SettingsButton";
import { WeeklyChallengesButton } from "@/components/WeeklyChallenges";
import { PlayerSeat } from "@/components/game/PlayerSeat";
import { CenterPile } from "@/components/game/CenterPile";
import { MyArea } from "@/components/game/MyArea";
import { GameOverModal } from "@/components/game/GameOverModal";
import { MatchEndBar } from "@/components/game/MatchEndBar";
import { Snowfall } from "@/components/game/Snowfall";
import { EmotePicker } from "@/components/game/EmotePicker";
import { RulesCheatSheet } from "@/components/game/RulesCheatSheet";
import { AbilityTargeting } from "@/components/game/AbilityTargeting";
import { abilityTargeting, canPickPlayer, TargetingSpreadContext } from "@/components/game/targetingRules";
import { AbilityAction, hasSpecialAbility, getAbilityDescription } from "@/components/game/helpers";
import { getSeatPositions, opponentsInTurnOrder, seatStyle } from "@/components/game/seatPositions";
import { SwapHighlight, SwapHighlightContext } from "@/components/game/swapHighlight";
import { LandscapePrompt } from "@/components/game/LandscapePrompt";
import { GameTutorial } from "@/components/game/GameTutorial";
import { TutorialCoach } from "@/components/game/TutorialCoach";
import { PowerTips } from "@/components/game/PowerTips";
import { WaitingRoom } from "@/components/game/WaitingRoom";
import { ProfessorTip } from "@/components/game/ProfessorTip";
import type { CoachTip } from "@shared/coach";
import type { FeatId } from "@shared/matchFeats";
import { TableMatId } from "@/lib/tableTheme";
import { AnimationEvent } from "@/components/animations/types";

type Translate = (key: string, vars?: Record<string, string>) => string;
type SendAction = (action: GameAction) => void;
type RegisterCard = (key: string, el: HTMLElement | null, card?: Card) => void;
type RevealedCard = { card: Card; playerName: string; timer?: ReturnType<typeof setTimeout> } | null;

function cx(flag: boolean, whenTrue: string, whenFalse: string) {
  return flag ? whenTrue : whenFalse;
}

export function OfflineBoot({
  isLoading,
  hasSaved,
  onHome,
  t,
}: {
  isLoading: boolean;
  hasSaved: boolean;
  onHome: () => void;
  t: Translate;
}) {
  if (!isLoading && !hasSaved) {
    return (
      <div className="min-h-screen bg-indigo-950 flex flex-col items-center justify-center text-white gap-6 p-8">
        <div className="text-2xl font-display text-center">{t("game.errorNotFound")}</div>
        <div className="text-white/50 text-center max-w-sm">{t("error.generic")}</div>
        <Button variant="primary" onClick={onHome}>
          {t("game.backToHome")}
        </Button>
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-indigo-950 flex flex-col items-center justify-center text-white">
      <div className="animate-pulse text-2xl font-display mb-4">{t("game.loading")}</div>
      <div className="text-white/50">{t("game.settingUp")}</div>
    </div>
  );
}

export function ConnectingScreen({ roomCode, t }: { roomCode: string; t: Translate }) {
  return (
    <div className="min-h-screen bg-indigo-950 flex flex-col items-center justify-center text-white">
      <div className="animate-pulse text-2xl font-display mb-4">{t("net.connecting")}</div>
      <div className="text-white/50">{t("net.room", { code: roomCode })}</div>
    </div>
  );
}

function GameTopBar({
  isCompact,
  isOffline,
  connected,
  roomCode,
  isDaily,
  hideCode,
  canEmote,
  onEmote,
  onExit,
  onCopyCode,
  status,
  t,
}: {
  status: ReactNode;
  isCompact: boolean;
  isOffline: boolean;
  connected: boolean;
  roomCode: string;
  isDaily: boolean;
  /** Na escolha de alvo os botões Cancelar e Trocar ocupam o canto do código. */
  hideCode: boolean;
  canEmote: boolean;
  onEmote: (emoteId: TableSignal) => void;
  onExit: () => void;
  onCopyCode: () => void;
  t: Translate;
}) {
  return (
    <div
      className={cn(
        "relative z-50 shrink-0 flex justify-between items-center",
        cx(isCompact, "px-1.5 pt-1 gap-1.5", "px-4 pt-2 gap-3"),
      )}
    >
      <div className="flex shrink-0 items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          className={cn(
            "bg-black/20 text-white border-white/20 backdrop-blur-sm",
            cx(isCompact, COMPACT_ICON_BUTTON, ""),
          )}
          onClick={onExit}
          aria-label={t("game.exit")}
        >
          <ArrowLeft className={cx(isCompact, "h-5 w-5", "mr-2 h-3.5 w-3.5")} />
          {cx(isCompact, "", t("game.exit"))}
        </Button>
        <div
          className={cn(
            "flex items-center [&_button]:bg-black/20 [&_button]:text-white [&_button]:border-white/20 [&_button]:backdrop-blur-sm [&_button]:hover:bg-black/30",
            cx(isCompact, COMPACT_ICON_GROUP, "gap-2"),
          )}
        >
          <VolumeControl />
          <TableThemeButton />
          <WeeklyChallengesButton />
          <SettingsButton />
        </div>
        <RulesCheatSheet compact={isCompact} />
        {canEmote ? <EmotePicker compact={isCompact} onSelect={onEmote} /> : null}
        {isOffline || connected ? null : <ReconnectBanner t={t} />}
      </div>
      <div className="flex min-w-0 flex-1 justify-center">{status}</div>
      {/* Contra bots não há código para copiar: no celular o espaço fica para o aviso da vez */}
      {isOffline && isCompact ? null : isDaily ? (
        <div className={cn(hideCode && "invisible", "shrink-0 bg-black/40 backdrop-blur-md rounded-full border border-white/10 font-bold", cx(isCompact, "px-2.5 py-1 text-[11px]", "px-4 py-1.5 text-base"))}>
          {t("daily.title")}
        </div>
      ) : (
        <button
          type="button"
          tabIndex={hideCode ? -1 : undefined}
          className={cn(
            hideCode && "invisible",
            "shrink-0 bg-black/40 backdrop-blur-md rounded-full border border-white/10 flex flex-col items-center cursor-pointer",
            cx(isCompact, "px-2.5 py-1", "px-4 py-1"),
          )}
          onClick={onCopyCode}
        >
          {isCompact ? null : <div className="text-white/60 font-mono text-[10px] leading-tight">{t("game.roomCode")}</div>}
          <div className={cn("font-bold tracking-widest font-mono flex items-center gap-1", cx(isCompact, "text-[11px]", "text-base leading-tight"))}>
            {roomCode} <Copy className={cn(cx(isCompact, "w-2.5 h-2.5", "w-3 h-3"))} />
          </div>
        </button>
      )}
    </div>
  );
}

function SpectatorBadge({ isCompact, t }: { isCompact: boolean; t: Translate }) {
  return (
    <div
      role="status"
      className={cn(
        "pointer-events-none absolute left-1/2 z-40 -translate-x-1/2 rounded-full border border-sky-300/60 bg-sky-950/85 font-semibold text-sky-100 shadow-lg",
        cx(isCompact, "bottom-1 px-2.5 py-0.5 text-[10px]", "bottom-3 px-4 py-1 text-sm"),
      )}
    >
      👁 {t("watch.badge")}
    </div>
  );
}

function ReconnectBanner({ t }: { t: Translate }) {
  return (
    <div className="pointer-events-none rounded-full bg-amber-500/90 text-amber-950 text-xs font-semibold px-3 py-1">
      {t("reconnect.banner")}
    </div>
  );
}

function RoundStatus({ isCompact, gameState, t }: { isCompact: boolean; gameState: GameState; t: Translate }) {
  const left = gameState.finalRoundsLeft ?? 1;
  const inFinalRounds = gameState.isFinalRound && !gameState.winnerId;
  return (
    <div className="shrink-0 text-center leading-tight">
      <div className={cn("font-bold text-yellow-400", cx(isCompact, "text-[10px]", "text-sm"))}>
        {t("game.round")} {gameState.round}
        {gameState.round < 5 ? "/5" : ""}
      </div>
      {inFinalRounds ? (
        <div className={cn("font-bold text-red-300", cx(isCompact, "text-[9px]", "text-[11px]"))}>
          {left <= 1 ? t("game.lastRound") : t("game.finalRoundsLeft", { count: String(left) })}
        </div>
      ) : gameState.round < 5 && !isCompact ? (
        <div className="text-[10px] text-white/60">{t("game.cunokuAfterRound5")}</div>
      ) : null}
    </div>
  );
}

function myTurnHint(gameState: GameState, phase: string | undefined, isCompact: boolean, t: Translate) {
  const card = gameState.drawnCard;
  const canUsePower = phase === "action" && card && !gameState.drawnFromDiscard && !gameState.forcedReplace && !gameState.jokerRevealed && hasSpecialAbility(card);
  if (canUsePower && !isCompact) return getAbilityDescription(card.rank, t);
  if (phase === "draw") return cx(isCompact, t("game.drawFromDeckShort"), t("game.drawFromDeck"));
  if (phase === "action") return cx(isCompact, t("game.replaceOrDiscardShort"), t("game.replaceOrDiscard"));
  return "";
}

/** Linha única de avisos: rodada, de quem é a vez e o que fazer. Fica sempre no mesmo lugar. */
function StatusLine({
  isCompact,
  gameState,
  graceSeconds,
  graceName,
  isMyTurn,
  phase,
  t,
}: {
  isCompact: boolean;
  gameState: GameState;
  graceSeconds: number | null;
  graceName: string;
  isMyTurn: boolean;
  phase: string | undefined;
  t: Translate;
}) {
  const currentName = gameState.players[gameState.currentPlayerIndex]?.name ?? "";
  const textSize = cx(isCompact, "text-[10px]", "text-sm");
  const secondsLeft = turnSecondsLeft(gameState.turnDeadline);
  const message = gameState.winnerId ? (
      <span className={cn("shrink-0 rounded-full bg-yellow-400 px-2 py-0.5 font-bold text-yellow-950", textSize)}>{t("game.gameOver")}</span>
    ) : graceSeconds != null && graceName ? (
      <span className={cn("truncate font-bold text-amber-300", textSize)}>
        {t("reconnect.turn", { name: graceName, seconds: String(graceSeconds) })}
      </span>
    ) : isMyTurn ? (
      <>
        <span className={cn("shrink-0 rounded-full bg-yellow-400 px-2 py-0.5 font-bold text-yellow-950", textSize)}>{t("game.yourTurn")}</span>
        <span className={cn("truncate text-yellow-100", textSize)}>{myTurnHint(gameState, phase, isCompact, t)}</span>
      </>
    ) : (
      <span className={cn("truncate text-white/80", textSize)}>
        {t("game.turn")}: <strong className="text-white">{currentName}</strong>
      </span>
    );
  return (
    <div
      data-turn-status
      className={cn(
        "flex min-w-0 items-center rounded-full border border-yellow-500/40 bg-black/50",
        cx(isCompact, "gap-1.5 px-2 py-0.5", "gap-3 px-4 py-1")
      )}
    >
      <RoundStatus isCompact={isCompact} gameState={gameState} t={t} />
      <span className="h-4 w-px shrink-0 bg-white/20" />
      {message}
      {secondsLeft != null && (
        <span
          className={cn(
            "shrink-0 rounded-full px-1.5 font-mono font-bold tabular-nums",
            textSize,
            isMyTurn && secondsLeft <= 10 ? "bg-red-600 text-white motion-safe:animate-pulse" : "bg-white/15 text-white/90"
          )}
          aria-label={t("game.turnTimeLeft", { seconds: String(secondsLeft) })}
        >
          {secondsLeft}s
        </span>
      )}
    </div>
  );
}

function ArcSeats({
  opponents,
  gameState,
  currentTurnPlayerId,
  revealed,
  activeEmotes,
  registerCardPosition,
  isCompact,
}: {
  opponents: Player[];
  gameState: GameState;
  currentTurnPlayerId: string | undefined;
  revealed: Record<string, Card>;
  activeEmotes: Record<string, string>;
  registerCardPosition: RegisterCard;
  isCompact: boolean;
}) {
  const seatPositions = getSeatPositions(opponents.length);
  return (
    <>
      {opponents.map((p, i) => (
        <ArcSeat
          key={p.id}
          player={p}
          index={i}
          opponents={opponents}
          seatPositions={seatPositions}
          gameState={gameState}
          currentTurnPlayerId={currentTurnPlayerId}
          revealed={revealed}
          emoteId={activeEmotes[p.id]}
          registerCardPosition={registerCardPosition}
          isCompact={isCompact}
        />
      ))}
    </>
  );
}

function ArcSeat({
  player,
  index,
  opponents,
  seatPositions,
  gameState,
  currentTurnPlayerId,
  revealed,
  emoteId,
  registerCardPosition,
  isCompact,
}: {
  player: Player;
  index: number;
  opponents: Player[];
  seatPositions: ReturnType<typeof getSeatPositions>;
  gameState: GameState;
  currentTurnPlayerId: string | undefined;
  revealed: Record<string, Card>;
  emoteId?: string;
  registerCardPosition: RegisterCard;
  isCompact: boolean;
}) {
  const pos = seatPositions[index] ?? seatPositions.at(-1)!;
  return (
    <PlayerSeat
      player={player}
      isActive={currentTurnPlayerId === player.id}
      showAllCards={!!gameState.winnerId}
      revealedCardKeys={Object.keys(revealed)}
      revealedCardsByKey={revealed}
      registerCardPosition={registerCardPosition}
      opponentCount={opponents.length}
      side={pos.side}
      compact={opponents.length >= 3 || isCompact}
      emoteId={emoteId}
      isDeclarer={isDeclarer(gameState, player.id)}
      team={teamOf(gameState, player.id)}
      heldCard={heldCardOf(gameState, player.id)}
      reconnectSeconds={reconnectSecondsOf(gameState, player.id)}
      sealedCardIds={sealedIds(gameState)}
      skipNextTurnIds={gameState.skipNextTurnIds}
      className="absolute z-20"
      style={seatStyle(pos)}
    />
  );
}

function RowSeats(props: Omit<Parameters<typeof ArcSeats>[0], "isCompact">) {
  const { opponents, gameState, currentTurnPlayerId, revealed, activeEmotes, registerCardPosition } = props;
  return (
    <div className={cn("absolute top-0 left-0 right-0 flex justify-center items-start pt-2 px-1 z-20", rowGap(opponents.length))}>
      {opponents.map((p) => (
        <PlayerSeat
          key={p.id}
          player={p}
          isActive={currentTurnPlayerId === p.id}
          showAllCards={!!gameState.winnerId}
          revealedCardKeys={Object.keys(revealed)}
          revealedCardsByKey={revealed}
          registerCardPosition={registerCardPosition}
          opponentCount={opponents.length}
          side="top"
          compact
          emoteId={activeEmotes[p.id]}
          isDeclarer={isDeclarer(gameState, p.id)}
          team={teamOf(gameState, p.id)}
          heldCard={heldCardOf(gameState, p.id)}
          reconnectSeconds={reconnectSecondsOf(gameState, p.id)}
          sealedCardIds={sealedIds(gameState)}
          skipNextTurnIds={gameState.skipNextTurnIds}
        />
      ))}
    </div>
  );
}

/** Tempo para voltar de quem caiu na própria vez; fora da vez, a mesa não espera (null). */
function reconnectSecondsOf(gameState: GameState, id: string): number | null {
  return gameState.reconnectPlayerId === id ? graceLeft(gameState.reconnectDeadline) : null;
}

/** Carta comprada que o jogador da vez ainda está decidindo (do descarte, a face é pública). */
function heldCardOf(gameState: GameState, id: string) {
  const current = gameState.players[gameState.currentPlayerIndex];
  if (!gameState.drawnCard || current?.id !== id || gameState.winnerId) return null;
  return { card: gameState.drawnCard, faceUp: gameState.drawnFromDiscard };
}

function inFinalRounds(gameState: GameState) {
  return !!gameState.isFinalRound && !gameState.winnerId;
}

function isDeclarer(gameState: GameState, id: string) {
  return inFinalRounds(gameState) && gameState.finalRoundDeclarerId === id;
}

/** Contador grande das rodadas finais, logo acima do baralho. */
function FinalRoundsBanner({ gameState, isCompact, t }: { gameState: GameState; isCompact: boolean; t: Translate }) {
  if (!inFinalRounds(gameState)) return null;
  const left = gameState.finalRoundsLeft ?? 1;
  const declarer = gameState.players.find((p) => p.id === gameState.finalRoundDeclarerId)?.name ?? "";
  // O posicionamento fica num div comum: a escala do Framer Motion apagaria o translate de centralizar
  return (
    <div className={cn("pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2", cx(isCompact, "mb-4", "mb-8"))}>
    <motion.div
      key={left}
      initial={{ scale: 1.4, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className={cn(
        "whitespace-nowrap rounded-full border-2 border-red-300 bg-red-700/90 text-center font-black uppercase tracking-wider text-white shadow-[0_0_24px_rgba(239,68,68,0.6)]",
        cx(isCompact, "px-2.5 py-0.5 text-[10px]", "px-5 py-1.5 text-base"),
      )}
      role="status"
    >
      {left <= 1 ? t("game.lastRound") : t("game.finalRoundsLeft", { count: String(left) })}
      {!isCompact && declarer ? (
        <span className="block text-[10px] font-semibold normal-case tracking-normal text-red-100">{t("game.declaredBy", { name: declarer })}</span>
      ) : null}
    </motion.div>
    </div>
  );
}

function sealedIds(gameState: GameState) {
  return gameState.sealedCards?.map((s) => s.cardId) ?? [];
}

function rowGap(count: number) {
  return count >= 4 ? "gap-1 flex-wrap" : "gap-2";
}

function FeltTable({
  isCompact,
  mat,
  useArcSeats,
  opponents,
  gameState,
  currentTurnPlayerId,
  revealed,
  activeEmotes,
  playerId,
  registerCardPosition,
  isMyTurn,
  phase,
  deckRef,
  discardRef,
  sendAction,
  onUseAbility,
  me,
  t,
}: {
  t: Translate;
  isCompact: boolean;
  mat: TableMatId;
  useArcSeats: boolean;
  opponents: Player[];
  gameState: GameState;
  currentTurnPlayerId: string | undefined;
  revealed: Record<string, Card>;
  activeEmotes: Record<string, string>;
  playerId: string;
  registerCardPosition: RegisterCard;
  isMyTurn: boolean;
  phase: string | undefined;
  deckRef: RefObject<HTMLDivElement>;
  discardRef: RefObject<HTMLDivElement>;
  sendAction: SendAction;
  onUseAbility: () => void;
  me: Player | undefined;
}) {
  const seats = { opponents, gameState, currentTurnPlayerId, revealed, activeEmotes, registerCardPosition };
  return (
    <div className={cn("flex-1 flex items-center justify-center relative min-h-0", cx(isCompact, "p-1", "p-3 md:p-4"))}>
      <div
        className={cn(
          "w-full relative felt-table shadow-2xl",
          `felt-${mat}`,
          inFinalRounds(gameState) && "felt-final",
          cx(isCompact, "max-w-none h-full rounded-xl", "max-w-6xl max-h-full aspect-[16/9] rounded-[100px]"),
        )}
      >
        <Snowfall mat={mat} />
        {useArcSeats ? <ArcSeats {...seats} isCompact={isCompact} /> : <RowSeats {...seats} />}
        <div className={cn("absolute left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-auto", cx(isCompact, "top-[47%]", "top-1/2"))}>
          <FinalRoundsBanner gameState={gameState} isCompact={isCompact} t={t} />
          <CenterPile
            gameState={gameState}
            isMyTurn={isMyTurn}
            phase={phase}
            deckRef={deckRef}
            discardRef={discardRef}
            onDrawDeck={() => sendAction({ type: "draw_deck" })}
            onDiscardDrawn={() => sendAction({ type: "discard_drawn" })}
            onUseAbility={onUseAbility}
          />
        </div>
        {me ? (
          <MyArea emoteId={activeEmotes[playerId]} revealedCards={revealed} gameState={gameState} me={me} isMyTurn={isMyTurn} phase={phase} sendAction={sendAction} registerCardPosition={registerCardPosition} />
        ) : null}
      </div>
    </div>
  );
}

function RevealOverlay({
  revealed,
  isCompact,
  isOffline,
  t,
  onClose,
}: {
  revealed: NonNullable<RevealedCard>;
  isCompact: boolean;
  isOffline: boolean;
  t: Translate;
  onClose: () => void;
}) {
  // Landscape phones often have width > 768 (isMobile=false) but short height —
  // always size the overlay for the viewport when compact.
  // A carta aparece de costas e gira em 3D logo depois que o painel abre
  const [faceUp, setFaceUp] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setFaceUp(true), 250);
    return () => clearTimeout(timer);
  }, []);
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] flex items-center justify-center p-[max(0.5rem,env(safe-area-inset-top,0px))] pb-[max(0.5rem,env(safe-area-inset-bottom,0px))]"
    >
      <button type="button" className="absolute inset-0 cursor-pointer border-0 bg-black/80 p-0 backdrop-blur-sm" onClick={onClose}>
        <span className="sr-only">{t("game.cardRevealed")}</span>
      </button>
      <motion.div
        initial={{ scale: 0.8, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.8, y: 20 }}
        className={cn(
          "relative z-10 bg-gradient-to-br from-indigo-900 to-purple-900 border-yellow-400 shadow-2xl flex flex-col items-center overflow-y-auto overscroll-contain",
          cx(
            isCompact,
            "mx-2 max-h-[min(92dvh,100%)] w-[min(92vw,22rem)] gap-2 rounded-2xl border-2 px-3 py-2.5",
            "max-w-md gap-6 rounded-3xl border-4 p-8",
          ),
        )}
      >
        <div className="text-center shrink-0">
          <h3 className={cn("font-bold text-yellow-400", cx(isCompact, "text-base mb-0.5", "text-2xl mb-2"))}>
            {t("game.cardRevealed")}
          </h3>
          <p className={cn("text-white/80", cx(isCompact, "text-xs", "text-base"))}>
            {t("game.playerHas").replace("{player}", revealed.playerName)}
          </p>
        </div>
        <div className="shrink-0">
          <PlayingCard
            card={revealed.card}
            hidden={!faceUp}
            animate={true}
            className={cx(isCompact, "w-20 h-[7.5rem]", "w-40 h-60")}
          />
        </div>
        <div className="text-center shrink-0">
          <p className={cn("text-white/60 font-mono", cx(isCompact, "text-[10px] leading-tight", "text-sm"))}>
            {t("game.visibleFor20s")}
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function ActiveTable(props: {
  isPortrait: boolean;
  isCompact: boolean;
  isMobile: boolean;
  isOffline: boolean;
  connected: boolean;
  roomCode: string;
  playerId: string;
  tableMat: TableMatId;
  gameState: GameState;
  me: Player | undefined;
  isMyTurn: boolean;
  phase: string | undefined;
  t: Translate;
  onExit: () => void;
  onCopyCode: () => void;
  onBackHome: () => void;
  onRematch: () => void;
  currentAnimation: AnimationEvent | null;
  onAnimationComplete: () => void;
  seatNotices: Record<string, SeatNotice>;
  personalAlert: PersonalAlert | null;
  cunokuCaller: string | null;
  onCunokuCallDone: () => void;
  revealedCards: Record<string, Card>;
  registerCardPosition: RegisterCard;
  deckRef: RefObject<HTMLDivElement>;
  discardRef: RefObject<HTMLDivElement>;
  sendAction: SendAction;
  abilityOpen: boolean;
  onAbilityOpenChange: (open: boolean) => void;
  onConfirmAbility: (action: AbilityAction) => void;
  revealedOpponentCard: RevealedCard;
  onCloseReveal: () => void;
  gameOverOpen: boolean;
  onGameOverOpenChange: (open: boolean) => void;
  activeEmotes: Record<string, string>;
  onEmote: (emoteId: TableSignal) => void;
  matchReward: MatchReward | null;
  swapHighlights: Record<string, SwapHighlight>;
  /** Só assistindo: sem emotes nem ações */
  spectating?: boolean;
  professorTip: (CoachTip & { id: number }) | null;
  onProfessorTipDone: () => void;
  newFeats: readonly FeatId[];
  /** Desafios da semana completados nesta partida */
  weeklyDone?: readonly ChallengeId[];
  albumNews?: readonly string[];
  /** Partida do tutorial jogável: o balão guia as primeiras jogadas */
  tutorial?: boolean;
}) {
  const { gameState, isCompact, t } = props;
  const opponents = opponentsInTurnOrder(gameState.players, props.playerId);
  const graceSeconds = graceLeft(gameState.reconnectDeadline);
  const graceName = gameState.players.find((p) => p.id === gameState.reconnectPlayerId)?.name ?? "";
  const currentTurnPlayerId = gameState.winnerId ? undefined : gameState.players[gameState.currentPlayerIndex]?.id;
  // Desafio diário vale uma tentativa por dia; quem só assiste não recomeça a mesa dos outros
  const onRematch = gameState.dailyDay || props.spectating ? undefined : props.onRematch;
  return (
    <TargetingSpreadContext.Provider value={targetingSpread(props.abilityOpen, gameState, props.playerId)}>
    <div className={cn("min-h-[100dvh] bg-neutral-900 text-white relative overflow-hidden flex flex-col pwa-safe game-landscape", props.cunokuCaller && "cunoku-shake")}>
      {props.isPortrait ? <LandscapePrompt /> : null}
      {props.spectating ? <SpectatorBadge isCompact={isCompact} t={t} /> : null}
      {props.cunokuCaller ? <CunokuCallOverlay playerName={props.cunokuCaller} onComplete={props.onCunokuCallDone} /> : null}
      <AnimationRenderer currentAnimation={props.currentAnimation} onComplete={props.onAnimationComplete} playerId={props.playerId} />
      <GameTopBar
        isDaily={!!gameState.dailyDay}
        hideCode={props.abilityOpen}
        canEmote={!gameState.winnerId && !props.spectating}
        onEmote={props.onEmote}
        isCompact={isCompact}
        isOffline={props.isOffline}
        connected={props.connected}
        roomCode={props.roomCode}
        onExit={props.onExit}
        onCopyCode={props.onCopyCode}
        status={<StatusLine isCompact={isCompact} gameState={gameState} graceSeconds={graceSeconds} graceName={graceName} isMyTurn={props.isMyTurn} phase={props.phase} t={t} />}
        t={t}
      />
      <PersonalAlertContext.Provider value={props.personalAlert}>
      <SeatNoticeContext.Provider value={props.seatNotices}>
      <SwapHighlightContext.Provider value={props.swapHighlights}>
      <FeltTable
        isCompact={isCompact}
        mat={props.tableMat}
        useArcSeats={!props.isPortrait}
        opponents={opponents}
        gameState={gameState}
        currentTurnPlayerId={currentTurnPlayerId}
        revealed={props.revealedCards}
        activeEmotes={props.activeEmotes}
        playerId={props.playerId}
        registerCardPosition={props.registerCardPosition}
        isMyTurn={props.isMyTurn}
        phase={props.phase}
        deckRef={props.deckRef}
        discardRef={props.discardRef}
        sendAction={props.sendAction}
        onUseAbility={() => props.onAbilityOpenChange(true)}
        me={props.me}
        t={t}
      />
      </SwapHighlightContext.Provider>
      </SeatNoticeContext.Provider>
      </PersonalAlertContext.Provider>
      <AbilityTargeting
        open={props.abilityOpen}
        onOpenChange={props.onAbilityOpenChange}
        drawnCard={gameState.drawnCard ?? null}
        players={gameState.players}
        playerId={props.playerId}
        sealedCardIds={sealedIds(gameState)}
        jokerRevealed={!!gameState.jokerRevealed}
        onConfirm={props.onConfirmAbility}
      />
      <AnimatePresence>
        {props.revealedOpponentCard ? (
          <RevealOverlay revealed={props.revealedOpponentCard} isCompact={props.isCompact} isOffline={props.isOffline} t={t} onClose={props.onCloseReveal} />
        ) : null}
      </AnimatePresence>
      <ProfessorTip tip={gameState.winnerId ? null : props.professorTip} onDone={props.onProfessorTipDone} />
      {props.tutorial ? <TutorialCoach gameState={gameState} playerId={props.playerId} compact={isCompact} /> : null}
      {!props.tutorial && showTutorial(gameState) ? (
        <>
          <GameTutorial />
          <PowerTips gameState={gameState} playerId={props.playerId} isMyTurn={props.isMyTurn} />
        </>
      ) : null}
      {gameState.winnerId && !props.gameOverOpen ? (
        <MatchEndBar compact={isCompact} onRematch={onRematch} rematchLabel={rematchLabelKey(gameState)} onShowResult={() => props.onGameOverOpenChange(true)} />
      ) : null}
      {gameState.winnerId ? (
        <GameOverModal
          open={props.gameOverOpen}
          onOpenChange={props.onGameOverOpenChange}
          players={gameState.players}
          winnerId={gameState.winnerId}
          localPlayerId={props.playerId}
          isOffline={props.isOffline}
          reward={props.matchReward}
          onBackHome={props.onBackHome}
          onRematch={onRematch}
          dailyDay={gameState.dailyDay ?? undefined}
          newFeats={props.newFeats}
          weeklyDone={props.weeklyDone}
          albumNews={props.albumNews}
          state={gameState}
        />
      ) : null}
    </div>
    </TargetingSpreadContext.Provider>
  );
}

/** Enquanto se escolhe uma carta, as mãos que dá para tocar abrem sem sobreposição. */
function targetingSpread(open: boolean, gameState: GameState, playerId: string): ReadonlySet<string> {
  const spec = open ? abilityTargeting(gameState.drawnCard?.rank, !!gameState.jokerRevealed) : null;
  if (spec?.pick !== "card") return NO_SPREAD;
  return new Set(gameState.players.filter((p) => canPickPlayer(spec, p.id, playerId)).map((p) => p.id));
}

const NO_SPREAD: ReadonlySet<string> = new Set();

/** Só mostra o relógio na reta final: os primeiros segundos não precisam de pressa. */
const TURN_CLOCK_VISIBLE_S = 20;

function turnSecondsLeft(deadline: number | null | undefined) {
  if (deadline == null) return null;
  const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  return left <= TURN_CLOCK_VISIBLE_S ? left : null;
}

function graceLeft(deadline: number | null | undefined) {
  if (deadline == null) return null;
  return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
}

function showTutorial(gameState: GameState) {
  return !gameState.winnerId && gameState.turnPhase !== "waiting";
}

function roomStillWaiting(gameState: GameState) {
  const fewPlayers = gameState.players.length < 2;
  const waiting = gameState.turnPhase === "waiting";
  return (fewPlayers || waiting) && !gameState.winnerId;
}

export function renderPregame(args: {
  playerId: string;
  isOffline: boolean;
  roomCode: string;
  t: Translate;
  isLoadingOffline: boolean;
  offlineHook: GameState | null;
  offlineSaved: GameState | null;
  onHome: () => void;
  gameState: GameState | null;
  fromQueue: boolean;
  queueCountdown: number | null;
  isHost: boolean;
  hostId: string | null;
  maxPlayers: number | null;
  onCopyCode: () => void;
  onShareInvite: () => void;
  onCopyDiscordInvite: () => void;
  onInviteFriend: (name: string) => void;
  onCopyLanUrl: () => void;
  networkMode: "lan" | "server";
  lanJoinUrl: string | null;
  onStart: () => void;
  /** Host alterou as regras na sala de espera */
  onChangeRules?: (rules: RoomRules) => void;
}) {
  if (!args.playerId || (!args.isOffline && !args.roomCode)) {
    return <div className="h-screen flex items-center justify-center">{args.t("game.invalidUrl")}</div>;
  }
  if (args.isOffline && (args.isLoadingOffline || !args.offlineHook)) {
    return <OfflineBoot isLoading={args.isLoadingOffline} hasSaved={!!args.offlineSaved} onHome={args.onHome} t={args.t} />;
  }
  if (!args.gameState || !roomStillWaiting(args.gameState)) return null;
  return (
    <WaitingRoom
      roomCode={args.roomCode}
      players={args.gameState.players}
      playerId={args.playerId}
      isHost={args.isHost}
      hostId={args.hostId}
      maxPlayers={args.maxPlayers}
      onCopyCode={args.onCopyCode}
      onShareInvite={args.onShareInvite}
      onCopyDiscordInvite={args.onCopyDiscordInvite}
      onInviteFriend={args.onInviteFriend}
      onCopyLanUrl={args.onCopyLanUrl}
      networkMode={args.networkMode}
      lanJoinUrl={args.lanJoinUrl}
      quickMatch={args.fromQueue}
      startCountdown={args.fromQueue ? args.queueCountdown : null}
      onStart={args.onStart}
      rules={rulesOf(args.gameState)}
      onChangeRules={args.isHost && !args.fromQueue ? args.onChangeRules : undefined}
    />
  );
}
