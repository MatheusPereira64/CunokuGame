import { useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { ToastAction } from "@/components/ui/toast";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/contexts/i18n-context";
import { isRankLoggedIn } from "@/lib/rankAuth";
import { sendPresence, waitingRoomFromLocation } from "@/lib/accountFriends";

const PRESENCE_MS = 60_000;

/**
 * Com a conta do ranking, o app avisa a cada minuto que está aberto (e em qual sala de espera),
 * para os amigos verem; os convites recebidos aparecem como aviso com o botão Entrar.
 */
export function FriendPresence() {
  const [location, setLocation] = useLocation();
  const { toast } = useToast();
  const { t } = useI18n();
  const room = waitingRoomFromLocation(location, typeof window === "undefined" ? "" : window.location.search);

  const ping = useRef<() => Promise<void>>(async () => undefined);
  ping.current = async () => {
    if (!isRankLoggedIn() || document.visibilityState !== "visible") return;
    try {
      const { invites } = await sendPresence(room);
      for (const invite of invites) {
        const name = invite.from.displayName || invite.from.nickname;
        toast({
          title: t("friendsAcc.invitedTitle", { name }),
          description: t("friendsAcc.invitedDesc", { code: invite.roomCode }),
          duration: 30_000,
          action: (
            <ToastAction altText={t("friendsAcc.join")} onClick={() => setLocation(`/join/${invite.roomCode}`)}>
              {t("friendsAcc.join")}
            </ToastAction>
          ),
        });
      }
    } catch {
      // Sem rede ou sessão expirada: tenta de novo no próximo minuto
    }
  };

  useEffect(() => {
    const timer = window.setInterval(() => void ping.current(), PRESENCE_MS);
    const onVisible = () => void ping.current();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // Ao abrir e a cada troca de sala (entrou ou saiu da espera), avisa na hora
  useEffect(() => {
    void ping.current();
  }, [room]);

  return null;
}
