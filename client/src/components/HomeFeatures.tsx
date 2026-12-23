import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { Bot, Swords, Undo2 } from "lucide-react";
import { Button } from "@/components/Button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useI18n } from "@/contexts/i18n-context";
import { useToast } from "@/hooks/use-toast";
import { api } from "@shared/routes";
import { apiUrl } from "@/lib/gameServer";
import {
  DEFAULT_CLOUD_SERVER,
  clearServerBase,
  isNativeApp,
  setLanJoinUrl,
  setNetworkMode,
  setServerBase,
} from "@/lib/gameServer";
import { clearActiveSession, loadActiveSession, rememberOnlineRoom, type ActiveSession } from "@/lib/activeSession";
import { clearOfflineResume, loadOfflineResume, restoreOfflineResume, type OfflineResume } from "@/lib/offlineResume";
import { isOffensiveName, nameOrNickname } from "@/lib/nickname";
import { prepareQueueBotsMatch } from "@/lib/offlineMatch";
import { BOTS_OFFER_MS } from "@shared/matchQueue";
import { cn } from "@/lib/utils";

type Props = {
  name: string;
  menuBtnClass: string;
  menuIconClass: string;
};

type QueueResponse = {
  status: "waiting" | "filling" | "countdown" | "matched";
  ticketId: string;
  playerId: string;
  code?: string;
  hostId?: string;
  position?: number;
  players?: number;
  secondsLeft?: number;
};

export function HomeFeatures({ name, menuBtnClass, menuIconClass }: Props) {
  const { t, language } = useI18n();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [offlineGame, setOfflineGame] = useState<OfflineResume | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [queueView, setQueueView] = useState<QueueResponse | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const [fillDeadline, setFillDeadline] = useState<number | null>(null);
  const cancelRef = useRef(false);
  const ticketRef = useRef("");
  /** Desde quando está sozinho na fila (null = já há mais alguém, ou não está procurando) */
  const [aloneSince, setAloneSince] = useState<number | null>(null);
  /** A procura acabou sem ninguém aparecer */
  const [nobodyCame, setNobodyCame] = useState(false);

  useEffect(() => {
    setSession(loadActiveSession());
    setOfflineGame(loadOfflineResume());
  }, []);

  useEffect(() => {
    if (!searching) return;
    const id = window.setInterval(() => setClock(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [searching]);

  useEffect(() => {
    if (queueView?.status !== "filling" || queueView.secondsLeft == null) return;
    setFillDeadline(Date.now() + queueView.secondsLeft * 1000);
  }, [queueView?.status, queueView?.secondsLeft]);

  const queueStatus = queueView?.status;
  useEffect(() => {
    setAloneSince(searching && queueStatus === "waiting" ? Date.now() : null);
  }, [searching, queueStatus]);
  const offerBots = aloneSince != null && clock - aloneSince >= BOTS_OFFER_MS;

  const useCloud = () => {
    if (isNativeApp()) setServerBase(DEFAULT_CLOUD_SERVER);
    else clearServerBase();
    setLanJoinUrl(null);
    setNetworkMode("server");
  };

  const rejoin = async () => {
    if (!session) return;
    useCloud();
    try {
      const res = await fetch(apiUrl(`/api/rooms/${session.code}`));
      if (!res.ok) {
        clearActiveSession();
        setSession(null);
        toast({ title: t("reconnect.gone"), variant: "destructive" });
        return;
      }
      rememberOnlineRoom({ code: session.code, playerId: session.playerId, name: session.name });
      setLocation(`/game/${session.code}?player=${session.playerId}`);
    } catch {
      toast({ title: t("error.generic"), variant: "destructive" });
    }
  };

  const startQueue = async () => {
    if (isOffensiveName(name)) return void toast({ title: t("moderation.nameNotAllowed"), variant: "destructive" });
    const playerName = nameOrNickname(name, language);
    useCloud();
    cancelRef.current = false;
    setSearching(true);
    setNobodyCame(false);
    setQueueView(null);
    try {
      const first = await fetch(apiUrl(api.matchmaking.enqueue.path), {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerName }),
      });
      if (!first.ok) throw new Error("queue");
      let data = api.matchmaking.enqueue.responses[200].parse(await first.json()) as QueueResponse;
      ticketRef.current = data.ticketId;
      setQueueView(data);
      for (let i = 0; i < 120 && data.status !== "matched"; i++) {
        if (cancelRef.current) return;
        await new Promise((r) => setTimeout(r, 1000));
        if (cancelRef.current) return;
        const poll = await fetch(apiUrl(`/api/matchmaking/${ticketRef.current}`), { cache: "no-store" });
        if (poll.status === 404) throw new Error("queue");
        if (!poll.ok) continue;
        data = api.matchmaking.enqueue.responses[200].parse(await poll.json()) as QueueResponse;
        setQueueView(data);
      }
      if (cancelRef.current) return;
      if (data.status === "waiting") {
        leaveQueue();
        setNobodyCame(true);
        return;
      }
      if (data.status !== "matched" || !data.code) throw new Error("queue");
      rememberOnlineRoom({
        code: data.code,
        playerId: data.playerId,
        name: playerName,
        hostId: data.hostId,
      });
      setQueueOpen(false);
      setLocation(`/game/${data.code}?player=${data.playerId}&queue=1`);
    } catch {
      toast({ title: t("error.generic"), variant: "destructive" });
    } finally {
      setSearching(false);
    }
  };

  const leaveQueue = () => {
    const ticketId = ticketRef.current;
    ticketRef.current = "";
    // Sem resposta, o servidor tira sozinho quem parou de consultar
    if (ticketId) void fetch(apiUrl(`/api/matchmaking/${ticketId}`), { method: "DELETE" }).catch(() => undefined);
  };

  const cancelQueue = () => {
    cancelRef.current = true;
    leaveQueue();
    setSearching(false);
    setQueueOpen(false);
  };

  /** Ninguém na fila: sai dela e começa na hora contra bots, no aparelho. */
  const playWithBots = () => {
    cancelQueue();
    setLocation(prepareQueueBotsMatch(nameOrNickname(name, language)));
  };

  return (
    <>
      {session && (
        <div className="w-full flex gap-2">
          <Button variant="secondary" size="lg" className={cn(menuBtnClass, "flex-1")} onClick={rejoin}>
            <Undo2 className={menuIconClass} /> {t("menu.rejoin")}
          </Button>
          <Button
            variant="outline"
            size="lg"
            className="shrink-0"
            onClick={() => {
              clearActiveSession();
              setSession(null);
            }}
          >
            {t("menu.dismissRejoin")}
          </Button>
        </div>
      )}

      {offlineGame && (
        <div className="w-full flex gap-2">
          <Button
            variant="secondary"
            size="lg"
            className={cn(menuBtnClass, "flex-1")}
            onClick={() => setLocation(restoreOfflineResume(offlineGame))}
            aria-label={`${t("menu.resumeOffline")}, ${t("menu.resumeOfflineDetail", {
              round: String(offlineGame.state.round),
              bots: String(offlineGame.state.players.filter((p) => p.isBot).length),
            })}`}
          >
            <Bot className={menuIconClass} />
            <span className="flex flex-col items-start leading-tight">
              <span>{t("menu.resumeOffline")}</span>
              <span className="text-xs font-normal opacity-80">
                {t("menu.resumeOfflineDetail", {
                  round: String(offlineGame.state.round),
                  bots: String(offlineGame.state.players.filter((p) => p.isBot).length),
                })}
              </span>
            </span>
          </Button>
          <Button
            variant="outline"
            size="lg"
            className="shrink-0"
            onClick={() => {
              clearOfflineResume();
              setOfflineGame(null);
            }}
          >
            {t("menu.dismissRejoin")}
          </Button>
        </div>
      )}

      <Button variant="secondary" size="lg" className={menuBtnClass} onClick={() => setQueueOpen(true)}>
        <Swords className={menuIconClass} /> {t("menu.quickMatch")}
      </Button>

      <Dialog open={queueOpen} onOpenChange={(open) => {
        if (searching) return;
        setQueueOpen(open);
        setNobodyCame(false);
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl text-indigo-900">{t("queue.title")}</DialogTitle>
            <DialogDescription>{t("queue.description")}</DialogDescription>
          </DialogHeader>
          {searching ? (
            <div className="py-6 text-center space-y-2">
              {queueView?.status === "countdown" ? (
                <div className="font-display text-3xl text-indigo-900">
                  {t("queue.countdown", { seconds: String(queueView.secondsLeft ?? 1) })}
                </div>
              ) : queueView?.status === "filling" ? (
                <>
                  <div className="font-display text-xl text-indigo-900">
                    {t("queue.filling", {
                      seconds: String(
                        fillDeadline != null
                          ? Math.max(0, Math.ceil((fillDeadline - clock) / 1000))
                          : (queueView.secondsLeft ?? 60)
                      ),
                    })}
                  </div>
                  <p className="text-sm text-gray-500">
                    {t("queue.players", { count: String(queueView.players ?? 2) })}
                  </p>
                </>
              ) : (
                <div className="animate-pulse font-display text-xl text-indigo-900">{t("queue.searching")}</div>
              )}
              {queueView?.status === "waiting" && queueView.position != null && (
                <p className="text-sm text-gray-500">{t("queue.position", { position: String(queueView.position) })}</p>
              )}
              {offerBots && <p className="pt-2 text-sm text-gray-700">{t("queue.botsHint")}</p>}
              <div className="flex flex-wrap justify-center gap-2 pt-4">
                {offerBots && (
                  <Button onClick={playWithBots}>
                    <Bot className="mr-2 h-5 w-5" aria-hidden="true" /> {t("queue.playBots")}
                  </Button>
                )}
                <Button variant="outline" onClick={cancelQueue}>{t("queue.cancel")}</Button>
              </div>
            </div>
          ) : nobodyCame ? (
            <div className="space-y-4 py-4 text-center">
              <p className="font-display text-xl text-indigo-900">{t("queue.nobody")}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={playWithBots}>
                  <Bot className="mr-2 h-5 w-5" aria-hidden="true" /> {t("queue.playBots")}
                </Button>
                <Button variant="outline" onClick={startQueue}>{t("queue.retry")}</Button>
              </div>
            </div>
          ) : (
            <Button className="w-full mt-2" onClick={startQueue}>{t("queue.start")}</Button>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
