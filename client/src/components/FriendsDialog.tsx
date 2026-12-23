import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { Check, LogIn, UserPlus, Users, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/Button";
import { Input } from "@/components/ui/input";
import { Avatar } from "@/components/Avatar";
import { RankBadge } from "@/components/RankBadge";
import { PushToggle } from "@/components/PushToggle";
import { ClubTab } from "@/components/ClubTab";
import { useI18n } from "@/contexts/i18n-context";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { fetchBlocked, unblockPlayer, type BlockedPerson } from "@/lib/moderation";
import { fetchRankMe, isRankLoggedIn } from "@/lib/rankAuth";
import type { ProfileAccent, ProfileIconId } from "@/lib/playerProfile";
import {
  addFriend,
  FRIEND_ERRORS,
  fetchFriends,
  fetchFriendsWeek,
  removeFriend,
  type FriendPerson,
  type FriendsList,
  type FriendsWeekRow,
  type FriendView,
} from "@/lib/accountFriends";

const REFRESH_MS = 30_000;

function PersonLine({ p, children }: { p: FriendPerson; children?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2 rounded-xl border border-gray-100 bg-white p-2">
      <Avatar name={p.displayName} compact hideLabel iconId={p.iconId as ProfileIconId} accent={p.accent as ProfileAccent} className="shrink-0 scale-75" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-bold text-indigo-950">{p.displayName}</div>
        <div className="truncate text-[11px] text-gray-500">@{p.nickname}</div>
      </div>
      {children}
    </li>
  );
}

function FriendRow({ friend, onRemove, onJoin }: { friend: FriendView; onRemove: () => void; onJoin: (code: string) => void }) {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);
  return (
    <PersonLine p={friend}>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className={cn("flex items-center gap-1 text-[11px] font-semibold", friend.online ? "text-emerald-700" : "text-gray-400")}>
          <span className={cn("h-2 w-2 rounded-full", friend.online ? "bg-emerald-500" : "bg-gray-300")} aria-hidden="true" />
          {friend.roomCode ? t("friendsAcc.inRoom", { code: friend.roomCode }) : t(friend.online ? "friendsAcc.online" : "friendsAcc.offline")}
        </span>
        <div className="flex items-center gap-1">
          <RankBadge rank={friend.rank} compact />
          {friend.roomCode && (
            <Button size="sm" className="h-7 px-2 text-xs" onClick={() => onJoin(friend.roomCode!)}>
              <LogIn className="mr-1 h-3 w-3" /> {t("friendsAcc.join")}
            </Button>
          )}
          {confirming ? (
            <Button size="sm" variant="outline" className="h-7 px-2 text-xs text-red-700" onClick={onRemove}>
              {t("friendsAcc.confirmRemove")}
            </Button>
          ) : (
            <button
              type="button"
              className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-red-600"
              aria-label={t("friendsAcc.remove", { name: friend.displayName })}
              onClick={() => setConfirming(true)}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </PersonLine>
  );
}

/** Quem você bloqueou, com o botão de desfazer. Sem ninguém, não ocupa espaço. */
function BlockedSection() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [blocked, setBlocked] = useState<BlockedPerson[]>([]);
  useEffect(() => {
    fetchBlocked()
      .then((r) => setBlocked(r.blocked))
      .catch(() => undefined);
  }, []);
  if (blocked.length === 0) return null;
  const undo = (id: number) =>
    unblockPlayer(id)
      .then(() => setBlocked((list) => list.filter((p) => p.blockId !== id)))
      .catch(() => toast({ title: t("error.generic"), variant: "destructive" }));
  return (
    <section>
      <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-gray-500">{t("moderation.blockedTitle")}</h3>
      <ul className="space-y-1.5">
        {blocked.map((p) => (
          <PersonLine key={p.blockId} p={p}>
            <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => void undo(p.blockId)}>
              {t("moderation.unblock")}
            </Button>
          </PersonLine>
        ))}
      </ul>
    </section>
  );
}

function FriendsTab({ list, myNickname, reload }: { list: FriendsList; myNickname: string | null; reload: () => void }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [nickname, setNickname] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    try {
      await work();
      if (success) toast({ title: success });
      reload();
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      toast({ title: t(FRIEND_ERRORS[code] ?? "error.generic"), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const add = () =>
    run(async () => {
      const { status } = await addFriend(nickname.trim());
      toast({ title: t(status === "friends" ? "friendsAcc.nowFriends" : "friendsAcc.requested", { name: nickname.trim().replace(/^@/, "") }) });
      setNickname("");
    });

  return (
    <div className="space-y-3">
      {myNickname && <p className="text-xs text-gray-600">{t("friendsAcc.yourUser", { nickname: myNickname })}</p>}
      <PushToggle />
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (nickname.trim()) void add();
        }}
      >
        <Input
          value={nickname}
          onChange={(e) => setNickname(e.target.value.toLowerCase().replace(/\s+/g, "_").slice(0, 17))}
          placeholder={t("friendsAcc.addPlaceholder")}
          aria-label={t("friendsAcc.addPlaceholder")}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="h-9 text-sm"
        />
        <Button type="submit" size="sm" className="h-9 shrink-0" isLoading={busy} disabled={!nickname.trim()}>
          <UserPlus className="mr-1 h-4 w-4" /> {t("friendsAcc.add")}
        </Button>
      </form>

      {list.incoming.length > 0 && (
        <section>
          <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-amber-700">{t("friendsAcc.incoming")}</h3>
          <ul className="space-y-1.5">
            {list.incoming.map((p) => (
              <PersonLine key={p.nickname} p={p}>
                <Button size="sm" className="h-7 px-2 text-xs" onClick={() => void run(() => addFriend(p.nickname), t("friendsAcc.nowFriends", { name: p.displayName }))}>
                  <Check className="mr-1 h-3 w-3" /> {t("friendsAcc.accept")}
                </Button>
                <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => void run(() => removeFriend(p.nickname))}>
                  {t("friendsAcc.decline")}
                </Button>
              </PersonLine>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-indigo-700">
          {t("friendsAcc.friends", { count: String(list.friends.length) })}
        </h3>
        {list.friends.length === 0 ? (
          <p className="rounded-lg bg-gray-50 p-3 text-center text-xs text-gray-600">{t("friendsAcc.empty")}</p>
        ) : (
          <ul className="space-y-1.5">
            {list.friends.map((f) => (
              <FriendRow key={f.nickname} friend={f} onRemove={() => void run(() => removeFriend(f.nickname))} onJoin={(code) => setLocation(`/join/${code}`)} />
            ))}
          </ul>
        )}
      </section>

      {list.outgoing.length > 0 && (
        <section>
          <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-gray-500">{t("friendsAcc.outgoing")}</h3>
          <ul className="space-y-1.5">
            {list.outgoing.map((p) => (
              <PersonLine key={p.nickname} p={p}>
                <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => void run(() => removeFriend(p.nickname))}>
                  {t("friendsAcc.cancel")}
                </Button>
              </PersonLine>
            ))}
          </ul>
        </section>
      )}
      <BlockedSection />
    </div>
  );
}

function WeekTab() {
  const { t } = useI18n();
  const [rows, setRows] = useState<FriendsWeekRow[] | null>(null);
  useEffect(() => {
    fetchFriendsWeek()
      .then((r) => setRows(r.rows))
      .catch(() => setRows([]));
  }, []);
  if (rows === null) return <p className="py-6 text-center text-sm text-gray-500">{t("competition.loading")}</p>;
  return (
    <div className="space-y-2">
      <p className="text-xs text-gray-600">{t("friendsAcc.weekHint")}</p>
      <ol className="space-y-1">
        {rows.map((r) => (
          <li key={`${r.rank}-${r.name}`} className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm", r.me ? "bg-amber-50 font-bold ring-1 ring-amber-300" : "bg-gray-50")}>
            <span className="w-5 text-right font-mono text-gray-500">{r.rank}</span>
            <span className="min-w-0 flex-1 truncate">
              {r.name}
              {r.me ? ` (${t("history.you")})` : ""}
            </span>
            <span className="text-xs text-gray-500">{t("friendsAcc.weekGames", { wins: String(r.wins), games: String(r.games) })}</span>
            <span className="shrink-0 whitespace-nowrap text-right font-mono font-bold text-indigo-900" title={t("league.pointsShort")}>
              {r.points} pts
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Amigos da conta do ranking: pedidos, quem está online (e em que sala) e o ranking da semana entre vocês. */
export function FriendsDialog({ compact = false, trigger }: { compact?: boolean; trigger?: ReactNode }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"friends" | "week" | "club">("friends");
  const [list, setList] = useState<FriendsList | null>(null);
  const [myNickname, setMyNickname] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const loggedIn = isRankLoggedIn();

  const reload = useCallback(() => {
    fetchFriends()
      .then((l) => {
        setList(l);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    if (!open || !loggedIn) return;
    reload();
    void fetchRankMe()
      .then((me) => setMyNickname(me?.nickname || null))
      .catch(() => undefined);
    const timer = window.setInterval(reload, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [open, loggedIn, reload]);

  const pending = list?.incoming.length ?? 0;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button
            variant="ghost"
            size="icon"
            className={cn("relative border border-indigo-200 bg-white/90 text-indigo-900 shadow-md hover:bg-white", compact && "h-8 w-8")}
            aria-label={t("friendsAcc.title")}
          >
            <Users className={cn(compact ? "h-4 w-4" : "h-5 w-5")} />
            {pending > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                {pending}
              </span>
            )}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className={cn("flex max-h-[90dvh] w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl sm:max-w-md", compact && "max-h-[94dvh] w-[min(96vw,30rem)] gap-2 p-3")}>
        <DialogHeader className={cn(compact && "space-y-0.5 pr-6 text-left")}>
          <DialogTitle className={cn("font-display text-indigo-900", compact ? "text-lg" : "text-2xl")}>{t("friendsAcc.title")}</DialogTitle>
          <DialogDescription className={cn(compact && "text-xs")}>{t("friendsAcc.description")}</DialogDescription>
        </DialogHeader>
        {!loggedIn ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">{t("friendsAcc.needAccount")}</p>
        ) : (
          <>
            <div className="flex gap-2" role="tablist">
              {(["friends", "week", "club"] as const).map((id) => (
                <Button
                  key={id}
                  role="tab"
                  aria-selected={tab === id}
                  size="sm"
                  variant={tab === id ? "primary" : "outline"}
                  className="flex-1"
                  onClick={() => setTab(id)}
                >
                  {t(`friendsAcc.tab.${id}`)}
                </Button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
              {failed && !list && <p className="py-6 text-center text-sm text-gray-600">{t("competition.offline")}</p>}
              {!failed && !list && tab === "friends" && <p className="py-6 text-center text-sm text-gray-500">{t("competition.loading")}</p>}
              {list && tab === "friends" && <FriendsTab list={list} myNickname={myNickname} reload={reload} />}
              {tab === "week" && <WeekTab />}
              {tab === "club" && <ClubTab />}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
