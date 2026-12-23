import { MatchReward, Player } from "@shared/schema";
import type { ChallengeId } from "@shared/weeklyChallenges";
import { WeeklyCompleted } from "@/components/WeeklyChallenges";
import { AlbumNews } from "@/components/BotAlbum";
import { TeamResult } from "./TeamResult";
import type { GameState } from "@shared/schema";
import { rematchLabelKey, TournamentStandings } from "./TournamentStandings";
import { Button } from "@/components/Button";
import { cn } from "@/lib/utils";
import { Award, Share2, Swords, Trophy } from "lucide-react";
import { useState } from "react";
import { drawResultCard, resultCardModel, shareResultImage } from "@/lib/resultImage";
import { FEAT_REWARDS, type FeatId } from "@shared/matchFeats";
import { getEmoteEmoji } from "@shared/emotes";
import { ScoreReveal } from "./ScoreReveal";
import { useIsCompactGame } from "@/hooks/use-landscape";
import { useI18n } from "@/contexts/i18n-context";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { loadProfile } from "@/lib/playerProfile";
import { countsForGlobalRank, isRankLoggedIn } from "@/lib/rankAuth";
import { useToast } from "@/hooks/use-toast";
import { challengeFromMatch, challengeUrl } from "@/lib/challengeLink";
import { shareLink } from "@/lib/shareLink";
import { ChallengeResult } from "./ChallengeResult";
import { DEFAULT_CLOUD_SERVER } from "@/lib/gameServer";
import { copyToClipboard } from "@/lib/clipboard";

interface GameOverModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  players: Player[];
  winnerId: string;
  localPlayerId?: string;
  isOffline?: boolean;
  /** Pontos de liga e posição no desafio diário, quando a partida vale ranking */
  reward?: MatchReward | null;
  onBackHome: () => void;
  /** Ausente no desafio diário, que tem uma tentativa por dia */
  onRematch?: () => void;
  /** Dia do desafio, para o texto compartilhado */
  dailyDay?: string;
  /** Conquistas desbloqueadas nesta partida */
  newFeats?: readonly FeatId[];
  /** Partida de torneio: classificação somada e botão de próxima partida */
  state?: GameState;
  /** Desafios da semana completados nesta partida */
  weeklyDone?: readonly ChallengeId[];
  /** Bots vencidos pela primeira vez nesta partida */
  albumNews?: readonly string[];
}

export function GameOverModal({
  open,
  onOpenChange,
  players,
  winnerId,
  localPlayerId,
  isOffline = false,
  reward,
  onBackHome,
  onRematch,
  dailyDay,
  newFeats = [],
  state,
  weeklyDone = [],
  albumNews = [],
}: GameOverModalProps) {
  const isCompact = useIsCompactGame();
  const { t } = useI18n();
  const { toast } = useToast();

  const [sharing, setSharing] = useState(false);

  // Contra bots: o link repete as mesmas cartas para um amigo tentar bater a pontuação
  const level = (sessionStorage.getItem(`offline_difficulty_${localPlayerId}`) as "easy" | "medium" | "hard" | null) ?? "medium";
  const challenge = isOffline && state && localPlayerId ? challengeFromMatch(state, localPlayerId, level) : null;
  const challengeText = challenge ? t("friendChallenge.share", { score: String(challenge.points) }) : "";

  /** Deitado e com o quarto botão, compartilhar vira só o ícone: assim cabe tudo em uma linha */
  const tightRow = isCompact && !!challenge;

  const sendChallenge = async () => {
    if (!challenge) return;
    const outcome = await shareLink(challengeText, challengeUrl(challenge));
    if (outcome === "copied") toast({ title: t("friendChallenge.copied"), description: t("friendChallenge.copiedDesc") });
    if (outcome === "failed") toast({ title: t("error.generic"), variant: "destructive" });
  };

  /** Texto que acompanha a imagem: o do desafio diário traz posição e sequência. */
  const shareText = () => {
    if (challenge) return `${challengeText}\n${challengeUrl(challenge)}`;
    const myScore = String(players.find((p) => p.id === localPlayerId)?.score ?? 0);
    const text =
      reward?.daily && dailyDay
        ? t("daily.shareText", {
            day: dailyDay,
            score: myScore,
            rank: String(reward.daily.rank),
            total: String(reward.daily.total),
            streak: String(reward.daily.streak),
          })
        : t("share.text", { score: myScore });
    return `${text}\n${DEFAULT_CLOUD_SERVER}`;
  };

  /** Cartão com o placar, pronto para mandar no grupo ou postar. Sem imagem, vai o texto. */
  const shareResult = async () => {
    setSharing(true);
    try {
      const card = resultCardModel({
        players,
        winnerId,
        localPlayerId,
        isOffline,
        dailyDay,
        state,
        t,
        host: new URL(DEFAULT_CLOUD_SERVER).host,
      });
      const outcome = await shareResultImage(await drawResultCard(card), shareText());
      if (outcome === "downloaded") toast({ title: t("share.saved") });
    } catch {
      const ok = await copyToClipboard(shareText());
      toast({ title: ok ? t("daily.copied") : t("error.generic") });
    } finally {
      setSharing(false);
    }
  };
  const winnerName = players.find((p) => p.id === winnerId)?.name || "";
  const profile = loadProfile();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "bg-white text-center sm:max-w-md",
          isCompact &&
            "w-[min(96vw,28rem)] max-h-[min(94dvh,100%)] overflow-y-auto p-3 !top-[max(2dvh,env(safe-area-inset-top,0px))] !translate-y-0",
        )}
      >
        <DialogHeader>
          <DialogTitle
            className={cn(
              "font-display text-indigo-900 flex items-center justify-center gap-3",
              isCompact ? "text-xl mb-2" : "text-4xl mb-4"
            )}
          >
            <Trophy className={cn("text-yellow-500", isCompact ? "w-6 h-6" : "w-10 h-10")} />
            {t("game.gameOver")}
          </DialogTitle>
          <DialogDescription className={cn(isCompact ? "text-sm" : "text-lg")}>
            {state?.winningTeam != null
              ? t("teams.won", { team: state.winningTeam === 0 ? "A" : "B" })
              : t("game.winnerIs").replace("{player}", winnerName)}
          </DialogDescription>
        </DialogHeader>

        <ScoreReveal players={players} winnerId={winnerId} localPlayerId={localPlayerId} localProfile={profile} compact={isCompact} />

        {state?.challenge && <ChallengeResult mine={players.find((p) => p.id === localPlayerId)?.score ?? 0} target={state.challenge.points} />}
        {state && <TeamResult state={state} />}
        {state?.tournament && <TournamentStandings state={state} localPlayerId={localPlayerId} />}

        <WeeklyCompleted ids={weeklyDone} />
        <AlbumNews ids={albumNews} />

        {newFeats.length > 0 && (
          <div className="mb-3 space-y-1.5">
            {newFeats.map((feat) => (
              <div key={feat} className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-left text-sm text-amber-950">
                <Award className="h-5 w-5 shrink-0 text-amber-600" />
                <span>
                  <span className="block font-bold">{t("feats.unlocked", { feat: t(`feats.${feat}.title`) })}</span>
                  <span className="block text-xs">
                    {FEAT_REWARDS[feat]
                      .map((r) => (r.type === "emote" ? `${getEmoteEmoji(r.id) ?? ""} ${t(`emote.${r.id}`)}` : `${t(r.type === "back" ? "theme.back" : "theme.mat")} ${t(`theme.${r.id}`)}`))
                      .join(" · ")}
                  </span>
                </span>
              </div>
            ))}
          </div>
        )}

        {!isRankLoggedIn() && !!localPlayerId && countsForGlobalRank(isOffline, players, localPlayerId) && (
          <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            {t("rank.saveScoreHint")}
          </p>
        )}

        {reward && (
          <div className="mb-4 rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-950">
            <div className="font-bold">+{reward.points} {t("league.pointsShort")}</div>
            {reward.daily && (
              <div>
                {t("daily.rewardSummary", {
                  rank: String(reward.daily.rank),
                  total: String(reward.daily.total),
                  streak: String(reward.daily.streak),
                })}
              </div>
            )}
          </div>
        )}

        {/* No celular deitado os botões ficam lado a lado: assim cabem sem rolar */}
        <div className={cn("flex gap-2", isCompact ? "flex-row [&>*]:flex-1" : "flex-col", tightRow && "gap-1.5 [&>*]:px-2 [&>*]:text-sm")}>
          {onRematch && (
            <Button onClick={onRematch} className="w-full">
              {t(state ? rematchLabelKey(state) : "game.playAgain")}
            </Button>
          )}
          {challenge && (
            <Button variant="secondary" onClick={() => void sendChallenge()} className="w-full gap-2">
              {!isCompact && <Swords className="h-4 w-4 shrink-0" aria-hidden="true" />}
              {t("friendChallenge.button")}
            </Button>
          )}
          <Button variant="secondary" onClick={() => void shareResult()} disabled={sharing} className={cn("w-full gap-2", tightRow && "!w-11 !flex-none")} aria-label={tightRow ? t("daily.share") : undefined}>
            <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!tightRow && t("daily.share")}
          </Button>
          <Button variant={onRematch ? "outline" : "primary"} onClick={onBackHome} className="w-full">
            {t("game.backToHome")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
