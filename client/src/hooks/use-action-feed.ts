import { useEffect, useRef, useState } from "react";
import type { GameState } from "@shared/schema";
import { ABILITY_KINDS, parseActionLog, seatTextKey, soundsOf, targetsViewer, type ActionEvent } from "@shared/actionFeed";
import { afterPileLanding } from "@/components/animations/tableHold";
import type { NoticeTone, PersonalAlert, SeatNotice } from "@/components/game/seatNotice";
import { vibrate } from "@/lib/haptics";
import { audioManager } from "@/utils/audioManager";

type Translate = (key: string, vars?: Record<string, string>) => string;

const BASIC_MS = 1900;
const ABILITY_MS = 3200;
const ALERT_MS = 3600;
/** Uma rajada de bots não vira uma fila longa: só as últimas linhas aparecem. */
const MAX_NEW_LINES = 6;
/** O alerta espera o som do poder aparecer, para os dois serem ouvidos. */
const ALERT_AFTER_POWER_S = 0.45;

/** O som sai quando a carta do poder cai na pilha, junto com o efeito na mesa. */
function playEventSounds(event: ActionEvent, viewerId: string) {
  const { power, alert } = soundsOf(event, viewerId);
  if (!power && !alert) return;
  afterPileLanding(() => {
    if (power) audioManager.playPower(power);
    if (alert) audioManager.playPower("alert", power ? ALERT_AFTER_POWER_S : 0);
  });
}

function toneOf(event: ActionEvent, viewerId: string): NoticeTone {
  if (event.kind === "penalty_draw" || event.kind === "penalty_skip") return "penalty";
  if (event.targetIds.includes(viewerId)) return "alert";
  return ABILITY_KINDS.has(event.kind) ? "ability" : "info";
}

/**
 * Avisos das jogadas dos outros: balão no assento de quem jogou e,
 * quando a jogada mexe nas suas cartas, um alerta no topo com vibração.
 */
export function useActionFeed(gameState: GameState | null | undefined, viewerId: string, t: Translate) {
  const [seatNotices, setSeatNotices] = useState<Record<string, SeatNotice>>({});
  const [personalAlert, setPersonalAlert] = useState<PersonalAlert | null>(null);
  /** Última jogada dos outros, com o nome de quem jogou (lida pelo leitor de tela) */
  const [announcement, setAnnouncement] = useState("");
  const seenLogs = useRef<number | null>(null);
  const nextId = useRef(1);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const tRef = useRef(t);
  tRef.current = t;

  // O jogo offline muta o array de logs no lugar: o que muda de verdade é o tamanho
  const stateRef = useRef(gameState);
  stateRef.current = gameState;
  const logCount = gameState?.logs?.length ?? null;

  /** Um timer por chave: um aviso novo substitui o anterior da mesma pessoa. */
  const restartTimer = (key: string, ms: number, run: () => void) => {
    const old = timers.current.get(key);
    if (old) clearTimeout(old);
    timers.current.set(key, setTimeout(run, ms));
  };

  const showSeatNotice = (actorId: string, notice: SeatNotice) => {
    setSeatNotices((current) => ({ ...current, [actorId]: notice }));
    restartTimer(actorId, notice.tone === "info" ? BASIC_MS : ABILITY_MS, () => {
      timers.current.delete(actorId);
      setSeatNotices((current) => {
        if (current[actorId]?.id !== notice.id) return current;
        const next = { ...current };
        delete next[actorId];
        return next;
      });
    });
  };

  const showPersonalAlert = (alert: PersonalAlert) => {
    setPersonalAlert(alert);
    vibrate("alert");
    restartTimer("__alert__", ALERT_MS, () => setPersonalAlert((cur) => (cur?.id === alert.id ? null : cur)));
  };

  useEffect(() => {
    const state = stateRef.current;
    if (logCount === null || !state) return;
    const logs = state.logs;
    const players = state.players;
    const previous = seenLogs.current;
    seenLogs.current = logs.length;
    // Primeiro estado (ou reconexão/revanche): não repete o histórico
    if (previous === null || logs.length <= previous) return;

    const named = players.map((p) => ({ id: p.id, name: p.name }));
    const me = players.find((p) => p.id === viewerId);
    for (const line of logs.slice(previous).slice(-MAX_NEW_LINES)) {
      const event = parseActionLog(line, named);
      if (!event) continue;
      playEventSounds(event, viewerId);
      if (event.actorId === viewerId) continue;
      const actor = players.find((p) => p.id === event.actorId);
      const vars = { ...event.vars };
      if (vars.target === me?.name && me) vars.target = tRef.current("feed.you");
      const notice: SeatNotice = {
        id: nextId.current++,
        kind: event.kind,
        text: tRef.current(seatTextKey(event, viewerId), vars),
        tone: toneOf(event, viewerId),
      };
      showSeatNotice(event.actorId, notice);
      if (actor) setAnnouncement(`${actor.name}: ${notice.text}`);
      if (actor && targetsViewer(event, viewerId)) {
        showPersonalAlert({
          id: notice.id,
          kind: event.kind,
          actorName: actor.name,
          text: tRef.current(`alert.${event.kind}`, { player: actor.name }),
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- os ajudantes só usam refs e setters estáveis
  }, [logCount, viewerId]);

  useEffect(() => {
    const all = timers.current;
    return () => {
      all.forEach((timer) => clearTimeout(timer));
      all.clear();
    };
  }, []);

  return { seatNotices, personalAlert, announcement };
}
