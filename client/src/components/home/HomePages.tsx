import { useState, type ReactNode } from "react";
import { BookUser, CalendarCheck, History, Paintbrush, Trophy, UserRound, Users } from "lucide-react";
import { ALBUM_BOTS, beatenCount } from "@shared/botCollection";
import { BotAlbumButton } from "@/components/BotAlbum";
import { Button } from "@/components/Button";
import { FriendsDialog } from "@/components/FriendsDialog";
import { HistoryDialog } from "@/components/HistoryDialog";
import { LeaderboardDialog } from "@/components/LeaderboardDialog";
import { LeagueDialog } from "@/components/LeagueDialog";
import { ProfileDialog } from "@/components/ProfileDialog";
import { ProfileStatTiles } from "@/components/ProfileDialogParts";
import { TableThemeButton } from "@/components/TableThemePicker";
import { WeeklyChallengesButton } from "@/components/WeeklyChallenges";
import { MenuRow } from "@/components/home/MenuRow";
import { useI18n } from "@/contexts/i18n-context";
import { useBotCollection } from "@/lib/botCollection";
import { getProfileAccent, getProfileIcon, loadProfile, winRate, type PlayerProfile } from "@/lib/playerProfile";
import { cn, fit } from "@/lib/utils";

function PageShell({ title, compact, children }: { title: string; compact: boolean; children: ReactNode }) {
  return (
    <section className={cn("relative z-10 w-full max-w-md self-start", fit(compact, "mx-auto", "pt-2"))}>
      <h2 className={cn("font-display font-black text-indigo-900", fit(compact, "mb-2 text-xl", "mb-4 text-3xl"))}>{title}</h2>
      <div className={cn("grid", fit(compact, "gap-2", "gap-3"))}>{children}</div>
    </section>
  );
}

/** Liga, amigos, ranking e histórico: tudo que envolve outros jogadores. */
export function SocialPage({ compact }: { compact: boolean }) {
  const { t } = useI18n();
  return (
    <PageShell title={t("home.tab.social")} compact={compact}>
      <LeagueDialog
        compact={compact}
        triggerClassName={cn("w-full h-auto", fit(compact, "py-2.5 text-sm", "py-5 text-lg"))}
        iconClassName={cn(fit(compact, "mr-2 h-4 w-4", "mr-3 h-5 w-5"))}
      />
      <FriendsDialog compact={compact} trigger={<MenuRow compact={compact} icon={Users} label={t("friendsAcc.title")} />} />
      <LeaderboardDialog compact={compact} trigger={<MenuRow compact={compact} icon={Trophy} label={t("rank.leaderboard")} />} />
      <HistoryDialog compact={compact} trigger={<MenuRow compact={compact} icon={History} label={t("history.title")} />} />
    </PageShell>
  );
}

/** O que o jogador junta e personaliza: álbum de bots, desafios da semana e visual da mesa. */
export function CollectionPage({ compact }: { compact: boolean }) {
  const { t } = useI18n();
  const collection = useBotCollection();
  return (
    <PageShell title={t("home.tab.collection")} compact={compact}>
      <BotAlbumButton
        trigger={
          <MenuRow
            compact={compact}
            icon={BookUser}
            label={t("album.title")}
            detail={`${beatenCount(collection)}/${ALBUM_BOTS.length}`}
          />
        }
      />
      <WeeklyChallengesButton trigger={<MenuRow compact={compact} icon={CalendarCheck} label={t("weekly.title")} />} />
      <TableThemeButton trigger={<MenuRow compact={compact} icon={Paintbrush} label={t("theme.title")} />} />
    </PageShell>
  );
}

interface ProfilePageProps {
  compact: boolean;
  /** Quem tentou jogar sem nome: o botão de editar pisca */
  highlight: boolean;
  onSaved: (profile: PlayerProfile) => void;
}

/** Cartão do jogador com os números da conta; editar nome, ícone e conta abre o perfil completo. */
export function ProfilePage({ compact, highlight, onSaved }: ProfilePageProps) {
  const { t } = useI18n();
  const [profile, setProfile] = useState(loadProfile);
  const Icon = getProfileIcon(profile.iconId);
  const accent = getProfileAccent(profile.accent);
  const name = profile.displayName.trim();

  return (
    <PageShell title={t("home.tab.profile")} compact={compact}>
      <div className={cn("rounded-2xl border border-indigo-100 bg-white/95 shadow-sm", fit(compact, "space-y-2 p-3", "space-y-4 p-4"))}>
        <div className="flex items-center gap-3">
          <div
            className={cn("flex shrink-0 items-center justify-center rounded-full border-2", fit(compact, "h-10 w-10", "h-14 w-14"), accent.ring, accent.bg, accent.text)}
            aria-hidden
          >
            <Icon className={fit(compact, "h-5 w-5", "h-8 w-8")} />
          </div>
          <p className={cn("min-w-0 truncate font-bold", fit(compact, "text-lg", "text-2xl"), name ? "text-indigo-950" : "text-gray-400")}>
            {name || t("home.noName")}
          </p>
        </div>
        <ProfileStatTiles isLandscapeMenu={compact} profile={profile} rate={winRate(profile.stats)} />
      </div>
      <ProfileDialog
        compact={compact}
        onSaved={(saved) => {
          setProfile(loadProfile());
          onSaved(saved);
        }}
        trigger={
          <Button
            variant="primary"
            className={cn("w-full", compact && "h-9 text-sm", highlight && "animate-pulse ring-4 ring-amber-400 ring-offset-2")}
          >
            <UserRound className="mr-2 h-5 w-5" aria-hidden /> {t("home.editProfile")}
          </Button>
        }
      />
    </PageShell>
  );
}
