import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { useI18n } from "@/contexts/i18n-context";
import { useToast } from "@/hooks/use-toast";
import { cn, fit } from "@/lib/utils";
import { isRankLoggedIn } from "@/lib/rankAuth";
import type { ProfileAccent, ProfileIconId } from "@/lib/playerProfile";
import { fetchFriends, FRIEND_ERRORS, inviteFriend, type FriendView } from "@/lib/accountFriends";

const REFRESH_MS = 30_000;

/**
 * Sala de espera: amigos da conta que estão online, com um botão para chamar.
 * O amigo recebe um aviso com "Entrar" no app ou no site, onde estiver.
 */
export function AccountFriendsCall({ roomCode, inRoom, compact }: { roomCode: string; inRoom: string[]; compact: boolean }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [online, setOnline] = useState<FriendView[]>([]);
  const [called, setCalled] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!isRankLoggedIn()) return;
    const load = () =>
      fetchFriends()
        .then((l) => setOnline(l.friends.filter((f) => f.online)))
        .catch(() => undefined);
    void load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  const here = new Set(inRoom.map((n) => n.trim().toLocaleLowerCase()));
  const shown = online.filter((f) => f.roomCode !== roomCode && !here.has(f.displayName.trim().toLocaleLowerCase()));
  if (shown.length === 0) return null;

  const call = async (friend: FriendView) => {
    try {
      await inviteFriend(friend.nickname, roomCode);
      setCalled((prev) => new Set(prev).add(friend.nickname));
      toast({ title: t("friendsAcc.called", { name: friend.displayName }) });
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      toast({ title: t(FRIEND_ERRORS[code] ?? "error.generic"), variant: "destructive" });
    }
  };

  return (
    <div className={fit(compact, "mt-2", "mb-4")}>
      <div className="mb-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300/90">{t("friendsAcc.onlineTitle")}</div>
      <div className="grid gap-1.5 [grid-template-columns:repeat(auto-fill,minmax(8.5rem,1fr))]">
        {shown.map((f) => (
          <button
            key={f.nickname}
            type="button"
            onClick={() => void call(f)}
            disabled={called.has(f.nickname)}
            className="flex min-w-0 items-center gap-1.5 rounded-xl bg-white/10 p-1.5 text-left transition-colors hover:bg-white/20 disabled:opacity-60"
            aria-label={t("friendsAcc.called", { name: f.displayName })}
          >
            <Avatar name={f.displayName} compact hideLabel iconId={f.iconId as ProfileIconId} accent={f.accent as ProfileAccent} className="-mx-1 shrink-0 scale-75" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-bold">{f.displayName}</span>
              <span className="flex items-center gap-1 text-[10px] text-emerald-300">
                <BellRing className="h-3 w-3" aria-hidden="true" />
                {called.has(f.nickname) ? "✓" : t("friendsAcc.call")}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
