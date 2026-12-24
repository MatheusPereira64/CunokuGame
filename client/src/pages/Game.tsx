import { useEffect, useLayoutEffect, useState, useRef, useCallback, useMemo, useSyncExternalStore } from "react";
import type { ChallengeId } from "@shared/weeklyChallenges";
import { markWeeklyRecorded, recordWeeklyMatch } from "@/lib/weekly";
import { carryToNextMatch } from "@shared/roomRules";
import { beginDeal, endDeal } from "@/components/animations/dealStore";
import { afterPileLanding, holdFace, holdPileCard, holdSlot, releaseAll, releaseFace, slotKey } from "@/components/animations/tableHold";
import { useRoute, useLocation } from "wouter";
import { useGameSocket } from "@/hooks/use-game-socket";
import { useOfflineGame } from "@/hooks/use-offline-game";
import { useTurnWarning } from "@/hooks/use-turn-warning";
import { GameState, Card, type GameAction } from "@shared/schema";
import { parseActionLog } from "@shared/actionFeed";
import { BOT_CHAT_COOLDOWN_MS, pickBotLine } from "@shared/botChat";
import { EMPTY_TALLY, evaluateFeats, tallyAction, type FeatId, type MatchTally } from "@shared/matchFeats";
import { coachTip, type CoachTip } from "@shared/coach";
import { addFeats, loadFeats } from "@/lib/feats";
import { recordBotCollection } from "@/lib/botCollection";
import { botLineOf, WIND_EFFECT_ID, type TableSignal } from "@shared/emotes";
import { JOKER_REVEAL_MS, KING_REVEAL_MS, PEEK_REVEAL_MS, revealCards, type CardReveal } from "@shared/cardPowers";
import { clearOwnPeeks, startOwnPeek } from "@/lib/ownPeeks";
import { specialBotOf } from "@shared/botRoster";
import { START_COUNTDOWN_MS } from "@shared/matchQueue";
import { useGameAnimations } from "@/components/animations";
import { useActionFeed } from "@/hooks/use-action-feed";
import { useToast } from "@/hooks/use-toast";
import { audioManager } from "@/utils/audioManager";
import { musicBotOf } from "@/utils/gameTracks";
import { reactionSound } from "@/lib/gameCues";
import { vibrate } from "@/lib/haptics";
import { rememberPlayers } from "@/lib/friends";
import { maskBlocked } from "@/lib/moderation";
import { TablePeopleContext, type TablePeople } from "@/components/game/TablePeople";
import { prepareOfflineMatch, type OfflineFlag } from "@/lib/offlineMatch";
import { createOfflineGame } from "@/utils/localGame";
import { useIsMobile } from "@/hooks/use-mobile";
import { useI18n } from "@/contexts/i18n-context";
import { abilityMessage, type AbilityAction } from "@/components/game/helpers";
import { useIsPortrait, lockLandscape, unlockOrientation, useIsCompactGame } from "@/hooks/use-landscape";
import { getLanJoinUrl, getNetworkMode } from "@/lib/gameServer";
import { clearActiveSession, saveActiveSession } from "@/lib/activeSession";
import { buildInviteUrl } from "@/lib/inviteLink";
import { loadTableTheme, subscribeTableTheme } from "@/lib/tableTheme";
import { copyToClipboard } from "@/lib/clipboard";
import { nameMirrorBots, recordPlayStyle, recordPlayStyleGame } from "@/lib/playStyle";
import type { SwapHighlight } from "@/components/game/swapHighlight";
import { ActiveTable, ConnectingScreen, renderPregame } from "@/pages/gameTable";
import { trackMatch } from "@/lib/usage";
import { applyOfflineSession, isOpeningDeal, leftWaitingRoom, matchInProgress, pendingTableHolds, playTableAnimations, syncFinishedMatch } from "@/pages/gameMotion";

const QUEUE_START_RETRY_MS = 2000;
/** O cumprimento do bot espera a distribuição das cartas. */
const BOT_GREETING_DELAY_MS = 2500;
const SWAP_HIGHLIGHT_MS = 6000;

/** Marca da partida offline guardada ao criar (professor, tutorial, Reflexo). */
function offlineFlag(isOffline: boolean, kind: "professor" | "tutorial" | "mirror", playerId: string): boolean {
  return isOffline && sessionStorage.getItem(`offline_${kind}_${playerId}`) === "1";
}

/** Leitor de tela: de quem é a vez (vazio com a partida encerrada). */
function turnAnnouncementText(gameState: GameState | null | undefined, playerId: string, t: (key: string, vars?: Record<string, string>) => string): string {
  if (!gameState || gameState.winnerId) return "";
  const turnPlayer = gameState.players[gameState.currentPlayerIndex];
  if (!turnPlayer) return "";
  return turnPlayer.id === playerId ? t("a11y.yourTurn") : t("a11y.turnOf", { player: turnPlayer.name });
}

export default function Game() {
  const [, params] = useRoute("/game/:code");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const isMobile = useIsMobile();
  const isCompact = useIsCompactGame();
  const isPortrait = useIsPortrait();
  const { t } = useI18n();
  const roomCode = params?.code || "";

  const searchParams = new URLSearchParams(window.location.search);
  // ?watch=1: só assistir. O id fictício nunca vai ao servidor e não bate com nenhum jogador
  const isSpectator = searchParams.get("watch") === "1";
  const playerId = isSpectator ? "spectator" : searchParams.get("player") || "";
  const isOffline = searchParams.get("mode") === "offline" || roomCode === "offline";
  const fromQueue = searchParams.get("queue") === "1";
  const tableTheme = useSyncExternalStore(subscribeTableTheme, loadTableTheme, loadTableTheme);
  const queueLastStartRef = useRef(0);
  const queueStartAtRef = useRef<number | null>(null);
  const [queueCountdown, setQueueCountdown] = useState<number | null>(null);

  // Modo offline: carrega estado do sessionStorage
  const [offlineGameState, setOfflineGameState] = useState<GameState | null>(null);
  const [botDifficulty, setBotDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [isLoadingOffline, setIsLoadingOffline] = useState(true);

  useEffect(() => {
    if (isOffline && playerId) {
      setIsLoadingOffline(true);
      applyOfflineSession(playerId, setOfflineGameState, setBotDifficulty, (description) => {
        toast({ title: t("error.generic"), description: t(description), variant: "destructive" });
      });
      setIsLoadingOffline(false);
      return;
    }
    if (!isOffline) setIsLoadingOffline(false);
  }, [isOffline, playerId, toast, t]);

  useEffect(() => {
    if (isOffline || isSpectator || !roomCode || !playerId) return;
    const name = sessionStorage.getItem(`playerName_${roomCode}`) || "";
    saveActiveSession({ code: roomCode, playerId, name, savedAt: Date.now() });
  }, [isOffline, roomCode, playerId]);

  const { gameState: offlineGameStateFromHook, sendAction: sendOfflineAction } = useOfflineGame(
    offlineGameState,
    playerId,
    botDifficulty
  );

  const {
    gameState: rawOnlineState,
    connected,
    sendAction: sendOnlineAction,
    socketRef,
    revealedCard: onlineRevealedCard,
    setRevealedCard: setOnlineRevealedCard,
    sendEmote: sendOnlineEmote,
    incomingEmote,
    matchReward,
    privateReveal,
    blockedIds,
    reportedIds,
    reportPlayer,
    blockPlayer,
  } = useGameSocket(isOffline ? "" : roomCode, isOffline ? "" : playerId, isSpectator);
  // De quem foi bloqueado não aparece o nome nem a reação
  const blockedLabel = t("moderation.blockedName");
  const onlineGameState = useMemo(() => maskBlocked(rawOnlineState, blockedIds, blockedLabel), [rawOnlineState, blockedIds, blockedLabel]);
  const tablePeople = useMemo<TablePeople | null>(
    () =>
      isOffline || isSpectator
        ? null
        : {
            people: (onlineGameState?.players ?? []).filter((p) => !p.isBot && p.id !== playerId).map(({ id, name }) => ({ id, name })),
            blocked: blockedIds,
            reported: reportedIds,
            report: reportPlayer,
            block: blockPlayer,
          },
    [isOffline, isSpectator, onlineGameState?.players, playerId, blockedIds, reportedIds, reportPlayer, blockPlayer],
  );

  // Posições das cartas na tela (para animações)
  const cardRefs = useRef<Map<string, { x: number; y: number; card?: Card; element?: HTMLElement }>>(new Map());

  const [abilityModalOpen, setAbilityModalOpen] = useState(false);
  const opponentRevealTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const [revealedOpponentCard, setRevealedOpponentCard] = useState<{
    card: Card;
    playerName: string;
    timer?: NodeJS.Timeout;
  } | null>(null);
  // Cartas de oponentes reveladas só neste cliente (habilidade 5/6): chave → face real
  const [revealedOpponentCardsInHand, setRevealedOpponentCardsInHand] = useState<Record<string, Card>>({});
  const [gameOverModalOpen, setGameOverModalOpen] = useState(false);

  // Emote visível por jogador; some sozinho depois de alguns segundos
  const [activeEmotes, setActiveEmotes] = useState<Record<string, string>>({});
  const emoteTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const showEmote = useCallback((emotePlayerId: string, emoteId: string) => {
    const timers = emoteTimersRef.current;
    const sound = reactionSound(emoteId);
    if (sound) audioManager.playArcade(sound);
    const previous = timers.get(emotePlayerId);
    if (previous) clearTimeout(previous);
    setActiveEmotes((current) => ({ ...current, [emotePlayerId]: emoteId }));
    timers.set(
      emotePlayerId,
      setTimeout(() => {
        setActiveEmotes(({ [emotePlayerId]: _removed, ...rest }) => rest);
        timers.delete(emotePlayerId);
        // Fala própria de bot é mais longa que um emote: fica mais tempo para dar para ler
      }, botLineOf(emoteId) ? 4000 : 2500),
    );
  }, []);

  useEffect(() => {
    if (incomingEmote && !blockedIds.has(incomingEmote.playerId)) showEmote(incomingEmote.playerId, incomingEmote.emoteId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bloquear alguém não pode repetir a última reação
  }, [incomingEmote, showEmote]);

  useEffect(() => {
    const timers = emoteTimersRef.current;
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, []);

  const handleSendEmote = (emoteId: TableSignal) => {
    // Online o emote volta pelo servidor; contra bots só existe nesta tela
    if (isOffline) showEmote(playerId, emoteId);
    else sendOnlineEmote(emoteId);
  };

  const gameState = isOffline ? offlineGameStateFromHook : onlineGameState;

  // O desafio diário é retomado pela própria tela dele, não pelo atalho de reentrar na sala
  const isDailyMatch = !!gameState?.dailyDay;
  useEffect(() => {
    if (isDailyMatch) clearActiveSession();
  }, [isDailyMatch]);
  const [, setReconnectTick] = useState(0);

  // Relógios da vez: redesenha a cada segundo enquanto algum estiver correndo
  const clockDeadline = gameState?.reconnectDeadline ?? gameState?.turnDeadline;
  useEffect(() => {
    if (!clockDeadline) return;
    setReconnectTick((n) => n + 1);
    const id = window.setInterval(() => setReconnectTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [clockDeadline]);

  useEffect(() => {
    if (!fromQueue || isOffline) return;
    if (gameState?.turnPhase !== "waiting" || gameState.players.length < 2) {
      if (gameState?.turnPhase === "waiting") {
        queueStartAtRef.current = null;
        setQueueCountdown(null);
      }
      return;
    }
    queueStartAtRef.current ??= Date.now() + START_COUNTDOWN_MS;
    const tick = () => {
      const startAt = queueStartAtRef.current;
      if (startAt == null) return;
      const left = Math.max(0, Math.ceil((startAt - Date.now()) / 1000));
      setQueueCountdown(left);
      if (left > 0) return;
      if (Date.now() - queueLastStartRef.current < QUEUE_START_RETRY_MS) return;
      if (socketRef.current?.readyState !== WebSocket.OPEN) return;
      queueLastStartRef.current = Date.now();
      socketRef.current.send(JSON.stringify({ type: "start_game" }));
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [fromQueue, isOffline, gameState, socketRef]);
  const rawSendAction = isOffline ? sendOfflineAction : sendOnlineAction;

  // Professor: partida offline criada com a dificuldade "professor" (os bots jogam no médio)
  const vsProfessor = offlineFlag(isOffline, "professor", playerId);
  // Tutorial jogável: partida arrumada para ensinar as primeiras jogadas
  const inTutorial = offlineFlag(isOffline, "tutorial", playerId);
  // Reflexo: bots offline que copiam o seu estilo
  const vsMirror = offlineFlag(isOffline, "mirror", playerId);
  const [professorTip, setProfessorTip] = useState<(CoachTip & { id: number }) | null>(null);
  const clearProfessorTip = useCallback(() => setProfessorTip(null), []);

  // Cada jogada enviada conta para as conquistas e, contra o Professor, ganha um comentário
  const tallyRef = useRef<MatchTally>(EMPTY_TALLY);
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const sendAction = useCallback(
    (action: GameAction) => {
      const state = gameStateRef.current;
      if (state) {
        tallyRef.current = tallyAction(tallyRef.current, state, playerId, action);
        // Seu estilo (para o Reflexo): o tutorial é arrumado e não conta
        if (!inTutorial && !isSpectator) recordPlayStyle(state, playerId, action);
        const myIndex = state.players.findIndex((p) => p.id === playerId);
        const tip = vsProfessor && myIndex === state.currentPlayerIndex ? coachTip(state, myIndex, action) : null;
        if (tip) setProfessorTip({ ...tip, id: Date.now() });
      }
      rawSendAction(action);
    },
    [rawSendAction, playerId, vsProfessor, inTutorial, isSpectator],
  );

  // Conquistas: avaliadas uma vez quando a partida termina; a revanche zera a contagem
  const [newFeats, setNewFeats] = useState<readonly FeatId[]>([]);
  const [weeklyDone, setWeeklyDone] = useState<readonly ChallengeId[]>([]);
  const [albumNews, setAlbumNews] = useState<readonly string[]>([]);
  useEffect(() => {
    const state = gameStateRef.current;
    if (!state?.winnerId) {
      tallyRef.current = EMPTY_TALLY;
      setNewFeats([]);
      setWeeklyDone([]);
      setAlbumNews([]);
      return;
    }
    if (isSpectator) return;
    const before = loadFeats();
    // Desafios da semana e álbum de bots: uma vez por partida (recarregar a página no fim não conta de novo);
    // o tutorial não vale
    const matchKey = `${playerId}:${state.winnerId}:${state.players.map((p) => p.score).join(",")}`;
    if (!inTutorial) recordPlayStyleGame(matchKey);
    const counts = !inTutorial && markWeeklyRecorded(matchKey);
    const weekly = counts
      ? recordWeeklyMatch({ state, playerId, tally: tallyRef.current, vsBots: isOffline, difficulty: botDifficulty })
      : { completed: [], feats: [] };
    const album = counts ? recordBotCollection(state, playerId) : { firstWins: [], feats: [] };
    setWeeklyDone(weekly.completed);
    setAlbumNews(album.firstWins);
    const earned = [
      ...evaluateFeats({ state, playerId, tally: tallyRef.current, vsProfessor, already: before }),
      ...weekly.feats,
      ...album.feats.filter((feat) => !before.includes(feat)),
    ];
    const hasAchievement = earned.length > 0 || weekly.completed.length > 0;
    // Com conquista na mesma partida, um som de cada vez
    if (album.firstWins.length > 0) setTimeout(() => audioManager.playArcade("album"), hasAchievement ? 1950 : 1200);
    if (!hasAchievement) return;
    addFeats(earned);
    setNewFeats(earned);
    setTimeout(() => audioManager.playAchievement(), 1200);
  }, [gameState?.winnerId, playerId, vsProfessor]);

  const {
    deckRef,
    discardRef,
    registerCardRef,
    currentAnimation,
    animateDraw,
    animateDiscard,
    animateReplace,
    animateSwap,
    animatePenalty,
    animateDeal,
    completeCurrentAnimation,
  } = useGameAnimations({
    gameState,
    playerId,
    cardRefs,
  });

  // Detecta mudanças de estado e dispara animações/sons
  const prevGameStateRef = useRef<GameState | null>(null);
  const animationTriggeredRef = useRef<Set<string>>(new Set());
  const hasDealtRef = useRef(false);

  // Antes de pintar a mesa: se vai haver distribuição, as cartas começam escondidas
  // e aparecem uma a uma conforme a animação as entrega
  const dealHiddenRef = useRef(false);
  useLayoutEffect(() => {
    if (!gameState || dealHiddenRef.current) return;
    const prev = prevGameStateRef.current;
    const willDeal = prev ? leftWaitingRoom(prev, gameState) : isOpeningDeal(gameState);
    if (!willDeal) return;
    dealHiddenRef.current = true;
    beginDeal();
  }, [gameState]);
  useEffect(() => () => {
    endDeal();
    releaseAll();
  }, []);

  // Antes de pintar: a carta trocada e a pilha de descarte esperam as cartas voadoras chegarem
  const heldIdsRef = useRef<Set<string>>(new Set());
  useLayoutEffect(() => {
    const prev = prevGameStateRef.current;
    if (!gameState || !prev) return;
    const { pileCardIds, slots } = pendingTableHolds(prev, gameState);
    for (const id of pileCardIds) {
      if (heldIdsRef.current.has(id)) continue;
      heldIdsRef.current.add(id);
      holdPileCard(id);
    }
    // Só a chave: o forEach passaria o índice como tempo de espera, e o lugar apareceria na hora
    slots.forEach((slot) => holdSlot(slot));
  }, [gameState]);

  useEffect(() => {
    if (!gameState) return;

    if (!prevGameStateRef.current) {
      prevGameStateRef.current = JSON.parse(JSON.stringify(gameState));
      if (isOpeningDeal(gameState) && !hasDealtRef.current) {
        hasDealtRef.current = true;
        setTimeout(() => {
          animateDeal();
          audioManager.playCardSlide();
        }, 450);
      }
      return;
    }

    const prevState = prevGameStateRef.current;
    if (leftWaitingRoom(prevState, gameState) && !hasDealtRef.current) {
      hasDealtRef.current = true;
      setTimeout(() => {
        animateDeal();
        audioManager.playCardSlide();
      }, 450);
    }

    const timeoutId = setTimeout(() => {
      playTableAnimations(
        prevState,
        gameState,
        playerId,
        animationTriggeredRef.current,
        { animateDraw, animateDiscard, animateReplace, animatePenalty, animateDeal },
      );
      prevGameStateRef.current = JSON.parse(JSON.stringify(gameState));
    }, 100);

    return () => clearTimeout(timeoutId);
  }, [gameState, animateDraw, animateDiscard, animateReplace, animatePenalty, animateDeal, playerId]);

  // Cleanup de timers ao desmontar
  useEffect(() => {
    const opponentTimers = opponentRevealTimers.current;
    return () => {
      clearOwnPeeks();
      opponentTimers.forEach((timer) => clearTimeout(timer));
      opponentTimers.clear();
    };
  }, []);

  /** Carta do oponente fica virada só para quem espiou, e volta ao verso em 20s. */
  const revealOpponentCardInHand = useCallback((targetPlayerId: string, targetCard: Card, durationMs = PEEK_REVEAL_MS) => {
    const cardKey = `${targetPlayerId}_${targetCard.id}`;
    setRevealedOpponentCardsInHand((prev) => ({ ...prev, [cardKey]: targetCard }));
    const previous = opponentRevealTimers.current.get(cardKey);
    if (previous) clearTimeout(previous);
    const timer = setTimeout(() => {
      opponentRevealTimers.current.delete(cardKey);
      setRevealedOpponentCardsInHand((prev) => {
        if (!prev[cardKey]) return prev;
        const next = { ...prev };
        delete next[cardKey];
        return next;
      });
    }, durationMs);
    opponentRevealTimers.current.set(cardKey, timer);
  }, []);

  /** Rei e Coringa: mostra as faces só neste cliente, pelo tempo do poder. */
  const showReveals = useCallback(
    (reveals: CardReveal[], durationMs: number) => {
      reveals.forEach(({ playerId: owner, cards }) => {
        cards.forEach((card) => revealOpponentCardInHand(owner, card, durationMs));
      });
      audioManager.playCardFlip();
      toast({
        title: t("game.cardsRevealed"),
        description: t("game.cardsRevealedDesc", { seconds: String(Math.round(durationMs / 1000)) }),
        duration: 4000,
      });
    },
    [revealOpponentCardInHand, toast, t],
  );

  useEffect(() => {
    if (privateReveal) afterPileLanding(() => showReveals(privateReveal.reveals, privateReveal.durationMs));
    // showReveals muda com o idioma, e isso não pode repetir a revelação
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [privateReveal]);

  // Bot raro, épico ou lendário na mesa: avisa uma vez por partida, do mais raro.
  // No tutorial não: o aviso cobria a primeira instrução
  const specialBot = specialBotOf(gameState?.players);
  useEffect(() => {
    if (!specialBot || inTutorial) return;
    const key = `bots_announced_${playerId}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    toast({
      title: t("bots.specialTitle", { name: specialBot.name }),
      description: specialBot.month === undefined
        ? t("bots.specialBody", { rarity: t(`bots.rarity.${specialBot.rarity}`) })
        : t("bots.eventBody"),
      duration: 5000,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só quando o bot especial muda
  }, [specialBot?.id, playerId]);

  // Remove revelações locais quando a carta não está mais na mão do oponente
  useEffect(() => {
    if (!gameState) return;
    setRevealedOpponentCardsInHand((prev) => {
      const keys = Object.keys(prev);
      if (keys.length === 0) return prev;
      let changed = false;
      const next = { ...prev };
      for (const key of keys) {
        const player = gameState.players.find((p) => key.startsWith(`${p.id}_`));
        if (!player) {
          delete next[key];
          changed = true;
          continue;
        }
        const revealedCardId = key.slice(player.id.length + 1);
        if (!player.hand.some((c) => c.id === revealedCardId)) {
          delete next[key];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [gameState]);

  // Carta revelada pelo servidor (online): popup 3s; mesa fica revelada só neste cliente
  useEffect(() => {
    if (!isOffline && onlineRevealedCard) {
      if (revealedOpponentCard?.timer) {
        clearTimeout(revealedOpponentCard.timer);
      }

      // O painel abre depois que a carta do poder cai na pilha
      let overlayTimer: ReturnType<typeof setTimeout> | undefined;
      let cancelled = false;
      afterPileLanding(() => {
        if (cancelled) return;
        overlayTimer = setTimeout(() => {
          setOnlineRevealedCard(null);
          setRevealedOpponentCard(null);
        }, 3000);

        setRevealedOpponentCard({
          card: onlineRevealedCard.card,
          playerName: gameStateRef.current?.players.find((p) => p.id === onlineRevealedCard.targetPlayerId)?.name ?? onlineRevealedCard.playerName,
          timer: overlayTimer,
        });
        audioManager.playCardFlip();

        const targetPlayerId = (onlineRevealedCard as any).targetPlayerId as string | undefined;
        if (targetPlayerId && onlineRevealedCard.card) {
          revealOpponentCardInHand(targetPlayerId, onlineRevealedCard.card);
        }
      });

      return () => {
        cancelled = true;
        clearTimeout(overlayTimer);
      };
    }
  }, [onlineRevealedCard, isOffline, setOnlineRevealedCard, revealOpponentCardInHand]);

  // Trava landscape só com a partida em andamento (menu/espera ficam livres)
  const isMatchInProgress = matchInProgress(gameState);

  useEffect(() => {
    if (!isMatchInProgress) {
      void unlockOrientation();
      return;
    }
    let unlock: (() => void) | undefined;
    let cancelled = false;
    void lockLandscape()
      .then((fn) => {
        if (cancelled) {
          fn();
          return;
        }
        unlock = fn;
      })
      .catch(() => {
        // Screen Orientation API indisponível neste dispositivo
      });
    return () => {
      cancelled = true;
      unlock?.();
      void unlockOrientation();
    };
  }, [isMatchInProgress]);

  // Troca: as cartas voam para o destino e ficam destacadas por alguns segundos
  const lastSwapCount = useRef<number | null>(null);
  const swapHighlightTimer = useRef<ReturnType<typeof setTimeout>>();
  const [swapHighlights, setSwapHighlights] = useState<Record<string, SwapHighlight>>({});
  useEffect(() => {
    if (!gameState) return;
    const swap = gameState.lastSwap;
    const count = swap?.count ?? 0;
    const previous = lastSwapCount.current;
    lastSwapCount.current = count;
    if (previous === null || !swap || count === previous) return;
    // Primeiro a carta do poder cai na pilha, depois a troca acontece. O som começa com o voo
    afterPileLanding(() =>
      animateSwap(swap.player1Id, swap.player1CardIndex, swap.player2Id, swap.player2CardIndex, () => {
        audioManager.playSwap();
        clearTimeout(swapHighlightTimer.current);
        // O destaque entra com os lugares já vazios, senão pisca por baixo da carta que está saindo
        swapHighlightTimer.current = setTimeout(() => {
          setSwapHighlights({ [swap.player2CardId]: "toSecond", [swap.player1CardId]: "toFirst" });
          swapHighlightTimer.current = setTimeout(() => setSwapHighlights({}), SWAP_HIGHLIGHT_MS);
        }, 300);
      }),
    );
  }, [gameState, animateSwap]);
  useEffect(() => () => clearTimeout(swapHighlightTimer.current), []);

  // Quem jogou o quê aparece no assento dele; o que mexe nas suas cartas vira alerta
  const { seatNotices, personalAlert, announcement } = useActionFeed(gameState, playerId, t);
  // Leitor de tela: a vez de quem joga e o que os outros fizeram
  const turnAnnouncement = turnAnnouncementText(gameState, playerId, t);

  // Vento: o efeito fica no assento atingido; o texto vem do aviso da jogada.
  const lastWindCount = useRef<number | null>(null);
  useEffect(() => {
    if (!gameState) return;
    const wind = gameState.lastWind;
    const count = wind?.count ?? 0;
    const previous = lastWindCount.current;
    lastWindCount.current = count;
    if (previous === null || !wind || count === previous) return;
    showEmote(wind.targetId, WIND_EFFECT_ID);
  }, [gameState, showEmote]);

  // Contra bots: de vez em quando um deles comenta a jogada (online quem faz isso é o servidor).
  // No tutorial o professor já fala bastante.
  const botChatPrev = useRef<GameState | null>(null);
  const botChatLast = useRef<Map<string, number>>(new Map());
  const botChatTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    // Partida que acabou de abrir: conta como o começo, para um bot cumprimentar a mesa
    const opening = !botChatPrev.current && gameState?.round === 1 && !gameState.logs.some((log) => parseActionLog(log, gameState.players));
    const prev = opening && gameState ? { ...gameState, turnPhase: "waiting" as const } : botChatPrev.current;
    // O jogo offline escreve no mesmo array de logs: sem a cópia, o "antes" já teria a jogada nova
    botChatPrev.current = gameState ? { ...gameState, logs: [...gameState.logs] } : null;
    if (!isOffline || inTutorial || !prev || !gameState) return;
    const now = Date.now();
    const line = pickBotLine(prev, gameState, Math.random, (id) => now - (botChatLast.current.get(id) ?? 0) >= BOT_CHAT_COOLDOWN_MS);
    if (!line) return;
    botChatLast.current.set(line.botId, now);
    // Um respiro depois da jogada, como alguém pensando no que dizer
    clearTimeout(botChatTimer.current);
    botChatTimer.current = setTimeout(() => showEmote(line.botId, line.signal), opening ? BOT_GREETING_DELAY_MS : 700);
  }, [gameState, isOffline, inTutorial, showEmote]);
  useEffect(() => () => clearTimeout(botChatTimer.current), []);

  // Detecta declaração de Cunoku; null até o primeiro estado, para não repetir o anúncio ao reconectar
  const prevFinalRound = useRef<boolean | null>(null);
  const [cunokuCaller, setCunokuCaller] = useState<string | null>(null);
  const finishCunokuCall = useCallback(() => setCunokuCaller(null), []);
  useEffect(() => {
    if (!gameState) return;
    if (gameState.isFinalRound && prevFinalRound.current === false) {
      const declarer = gameState.players.find((p) => p.id === gameState.finalRoundDeclarerId);
      if (declarer) {
        setCunokuCaller(declarer.name);
        audioManager.playCunokuCall();
        vibrate("cunoku");
      }
    }
    prevFinalRound.current = gameState.isFinalRound || false;
  }, [gameState?.isFinalRound, gameState?.finalRoundDeclarerId]);

  const me = gameState?.players.find((p) => p.id === playerId);
  // Partida encerrada não tem mais vez de ninguém (sem destaque, aviso de tempo ou ações)
  const isMyTurn = !gameState?.winnerId && gameState?.players[gameState.currentPlayerIndex]?.id === playerId;
  const phase = gameState?.turnPhase;

  // Som suave quando o turno passa a ser meu
  const prevIsMyTurn = useRef(false);
  useEffect(() => {
    if (isMyTurn && !prevIsMyTurn.current && !gameState?.winnerId) {
      audioManager.playYourTurn();
      vibrate("turn");
    }
    prevIsMyTurn.current = !!isMyTurn;
  }, [isMyTurn, gameState?.winnerId]);

  // Faltando 10 segundos: som, vibração e notificação com o app em segundo plano
  useTurnWarning(gameState, !!isMyTurn, { title: t("game.timeWarningTitle"), body: t("game.timeWarningBody") });

  // Música da partida (o Imperador traz a dele)
  const musicBot = musicBotOf(gameState?.players);
  useEffect(() => {
    if (gameState && !gameState.winnerId) {
      audioManager.playGameMusic(musicBot);
    }
    return () => {
      audioManager.stopAllMusic();
    };
  }, [gameState?.winnerId, musicBot]);

  useEffect(() => {
    syncFinishedMatch({
      winnerId: gameState?.winnerId,
      me,
      playerId,
      roomCode,
      isOffline,
      players: gameState?.players,
      state: gameState,
      botDifficulty,
      vsProfessor,
      setGameOverModalOpen,
      toast,
      t,
    });
  }, [gameState?.winnerId, playerId, me, roomCode, isOffline, gameState?.players, botDifficulty, vsProfessor, toast, t]);


  const handleCopyCode = async () => {
    const ok = await copyToClipboard(roomCode);
    toast({
      title: ok ? t("game.copied") : t("error.generic"),
      description: ok ? t("game.copiedDesc") : roomCode,
    });
  };

  /** Convite pronto para o Discord: o link vira um cartão no canal e o código aparece destacado. */
  const handleCopyDiscordInvite = async () => {
    const text = t("invite.discordText", { url: buildInviteUrl(roomCode), code: roomCode });
    const ok = await copyToClipboard(text);
    toast({ title: ok ? t("invite.discordCopied") : t("error.generic"), description: ok ? t("invite.discordCopiedDesc") : text });
  };

  const handleShareInvite = async (text: string = roomCode) => {
    const url = buildInviteUrl(roomCode);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Cunoku", text, url });
        return;
      } catch {
        // usuário cancelou ou o WebView não completou — cai no clipboard
      }
    }
    const ok = await copyToClipboard(url);
    toast({
      title: ok ? t("invite.copied") : t("error.generic"),
      description: ok ? t("invite.copiedDesc") : url,
    });
  };

  const handleCopyLanUrl = async () => {
    const url = getLanJoinUrl() || window.location.origin;
    const ok = await copyToClipboard(url);
    toast({
      title: ok ? t("game.copied") : t("error.generic"),
      description: ok ? t("waiting.lanUrlCopied") : url,
    });
  };

  // Espiar a própria carta: ela vira depois que a carta do poder cai na pilha e volta a se esconder em 20s (só visual)
  const showOwnPeek = (state: GameState, cardIndex: number) => {
    const faceKey = slotKey(playerId, cardIndex);
    holdFace(faceKey);
    afterPileLanding(() => {
      releaseFace(faceKey);
      audioManager.playCardFlip();
    });
    // O estado da mesa troca a cada jogada; a contagem fica pela carta, não pelo estado antigo
    const cardId = state.players.find((p) => p.id === playerId)?.hand[cardIndex]?.id;
    if (cardId) startOwnPeek(cardId, PEEK_REVEAL_MS);
  };

  // Offline não há servidor: a carta espiada do oponente vem do estado local (online chega por private_info)
  const showOpponentPeekOffline = (state: GameState, targetPlayerId: string, targetCardIndex: number) => {
    const targetPlayer = state.players.find((p) => p.id === targetPlayerId);
    const peekedCard = targetPlayer?.hand[targetCardIndex];
    if (!targetPlayer || !peekedCard) return;
    if (revealedOpponentCard?.timer) clearTimeout(revealedOpponentCard.timer);
    // O painel abre depois que a carta do poder cai na pilha
    afterPileLanding(() => {
      const overlayTimer = setTimeout(() => setRevealedOpponentCard(null), 3000);
      setRevealedOpponentCard({ card: peekedCard, playerName: targetPlayer.name, timer: overlayTimer });
      revealOpponentCardInHand(targetPlayerId, peekedCard);
      audioManager.playCardFlip();
    });
  };

  // Efeitos na tela antes de enviar a habilidade (Rei e Coringa offline mostram as faces do estado local)
  const playAbilityLocally = (state: GameState, action: AbilityAction) => {
    if (action.kind === "peek_own") showOwnPeek(state, action.cardIndex);
    if (!isOffline) return;
    if (action.kind === "peek_opponent") showOpponentPeekOffline(state, action.targetPlayerId, action.targetCardIndex);
    if (action.kind === "king") {
      const reveals = revealCards(state, [action.targetPlayerId]);
      afterPileLanding(() => showReveals(reveals, KING_REVEAL_MS));
    }
    if (action.kind === "joker_reveal") {
      const reveals = revealCards(state, state.players.map((p) => p.id));
      afterPileLanding(() => showReveals(reveals, JOKER_REVEAL_MS));
    }
  };

  // Resolve a ação escolhida no modal de habilidade
  const confirmAbility = (action: AbilityAction) => {
    if (!gameState || !me) return;
    playAbilityLocally(gameState, action);
    sendAction(abilityMessage(action, playerId));
    if (action.kind === "wind") audioManager.playSwap();
  };

  // Quem jogou online com você entra na lista de amigos e recentes do aparelho
  const tablemates = !isOffline && gameState && gameState.turnPhase !== "waiting"
    ? gameState.players.filter((p) => !p.isBot && p.id !== playerId && !blockedIds.has(p.id))
    : [];
  const tablematesKey = tablemates.map((p) => p.name).join("|");
  useEffect(() => {
    if (tablemates.length > 0) rememberPlayers(tablemates);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só quando muda quem está na mesa
  }, [tablematesKey]);

  // Medição anônima: partida começada e terminada (quem só assiste não conta)
  const matchOngoing = Boolean(gameState && gameState.turnPhase !== "waiting");
  useEffect(() => {
    const state = gameStateRef.current;
    if (!state || isSpectator) return;
    trackMatch({ state, playerId, matchId: isOffline ? playerId : roomCode, isOffline, tutorial: inTutorial });
  }, [matchOngoing, gameState?.winnerId, isSpectator, playerId, roomCode, isOffline, inTutorial]);

  // Revanche: online o servidor monta a nova partida para todos; offline começa outra contra os mesmos bots
  const handleRematch = () => {
    if (!gameState) return;
    if (isOffline) {
      const myName = gameState.players.find((p) => p.id === playerId)?.name ?? "";
      const difficulty = (sessionStorage.getItem(`offline_difficulty_${playerId}`) as "easy" | "medium" | "hard" | null) ?? "medium";
      // Mesmas regras; o torneio continua somando (ou recomeça, se já teve campeão)
      const fresh = createOfflineGame(myName, gameState.players.filter((p) => p.isBot).length, difficulty, carryToNextMatch(gameState));
      if (vsMirror) nameMirrorBots(fresh.gameState, t("bots.mirrorName"));
      const flags: OfflineFlag[] = [...(vsMirror ? (["mirror"] as const) : []), ...(vsProfessor ? (["professor"] as const) : [])];
      window.location.assign(prepareOfflineMatch(fresh, difficulty, flags));
      return;
    }
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: "rematch" }));
      return;
    }
    toast({ title: t("net.error"), description: t("net.notConnected"), variant: "destructive" });
  };

  // Partida nova (revanche): o resultado da anterior sai da tela
  useEffect(() => {
    if (!gameState?.winnerId) setGameOverModalOpen(false);
  }, [gameState?.winnerId]);

  const startTable = () => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: "start_game" }));
      return;
    }
    toast({ title: t("net.error"), description: t("net.notConnected"), variant: "destructive" });
  };

  const closeReveal = () => {
    if (revealedOpponentCard?.timer) clearTimeout(revealedOpponentCard.timer);
    setRevealedOpponentCard(null);
    if (!isOffline) setOnlineRevealedCard(null);
  };

  const storedHostId = sessionStorage.getItem(`hostId_${roomCode}`);
  const pregame = renderPregame({
    playerId,
    isOffline,
    roomCode,
    t,
    isLoadingOffline,
    offlineHook: offlineGameStateFromHook,
    offlineSaved: offlineGameState,
    onHome: () => setLocation("/"),
    gameState,
    fromQueue,
    queueCountdown,
    isHost: storedHostId === playerId,
    hostId: storedHostId,
    maxPlayers: Number(sessionStorage.getItem(`maxPlayers_${roomCode}`)) || null,
    onCopyCode: handleCopyCode,
    onShareInvite: () => void handleShareInvite(),
    onCopyDiscordInvite: () => void handleCopyDiscordInvite(),
    onInviteFriend: (name: string) => void handleShareInvite(t("friends.inviteText", { name, code: roomCode })),
    onCopyLanUrl: handleCopyLanUrl,
    networkMode: getNetworkMode(),
    lanJoinUrl: getLanJoinUrl(),
    onStart: startTable,
    onChangeRules: (rules) => {
      if (socketRef.current?.readyState === WebSocket.OPEN) socketRef.current.send(JSON.stringify({ type: "set_rules", rules }));
    },
  });
  if (pregame) return <TablePeopleContext.Provider value={tablePeople}>{pregame}</TablePeopleContext.Provider>;
  if (!gameState) return <ConnectingScreen roomCode={roomCode} t={t} />;

  return (
    <TablePeopleContext.Provider value={tablePeople}>
    {/* Leitor de tela: só texto, fora da vista. A vez é anunciada à parte das jogadas */}
    <div className="sr-only" aria-live="polite" aria-atomic="true">{turnAnnouncement}</div>
    <div className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
    <ActiveTable
      isPortrait={isPortrait}
      isCompact={isCompact}
      isMobile={isMobile}
      isOffline={isOffline}
      connected={connected}
      roomCode={roomCode}
      playerId={playerId}
      tableMat={tableTheme.mat}
      gameState={gameState}
      me={me}
      isMyTurn={!!isMyTurn}
      phase={phase}
      t={t}
      onExit={() => setLocation("/")}
      onCopyCode={handleCopyCode}
      onRematch={handleRematch}
      onBackHome={() => {
        clearActiveSession();
        setLocation("/");
      }}
      currentAnimation={currentAnimation}
      onAnimationComplete={completeCurrentAnimation}
      seatNotices={seatNotices}
      personalAlert={personalAlert}
      cunokuCaller={cunokuCaller}
      onCunokuCallDone={finishCunokuCall}
      revealedCards={revealedOpponentCardsInHand}
      registerCardPosition={registerCardRef}
      deckRef={deckRef}
      discardRef={discardRef}
      sendAction={sendAction}
      abilityOpen={abilityModalOpen}
      onAbilityOpenChange={setAbilityModalOpen}
      onConfirmAbility={confirmAbility}
      revealedOpponentCard={revealedOpponentCard}
      onCloseReveal={closeReveal}
      gameOverOpen={gameOverModalOpen}
      onGameOverOpenChange={setGameOverModalOpen}
      activeEmotes={activeEmotes}
      onEmote={handleSendEmote}
      matchReward={matchReward}
      swapHighlights={swapHighlights}
      spectating={isSpectator}
      professorTip={professorTip}
      tutorial={inTutorial}
      onProfessorTipDone={clearProfessorTip}
      newFeats={newFeats}
      weeklyDone={weeklyDone}
      albumNews={albumNews}
    />
    </TablePeopleContext.Provider>
  );
}
