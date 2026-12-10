import { useState, useEffect, useId } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/Button";
import { audioManager } from "@/utils/audioManager";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useIsCompactGame, useIsPortrait } from "@/hooks/use-landscape";
import { cn } from "@/lib/utils";
import { useI18n } from "@/contexts/i18n-context";
import { hapticsEnabled, setHapticsEnabled, vibrate } from "@/lib/haptics";

export function VolumeControl() {
  const [musicVolume, setMusicVolume] = useState(audioManager.getMusicVolume());
  const [sfxVolume, setSfxVolume] = useState(audioManager.getSfxVolume());
  const [isMuted, setIsMuted] = useState(audioManager.getMuted());
  const [haptics, setHaptics] = useState(hapticsEnabled());
  const hapticsId = useId();
  const toggleHaptics = () => {
    const next = !haptics;
    setHapticsEnabled(next);
    setHaptics(next);
    if (next) vibrate("turn");
  };
  const [isOpen, setIsOpen] = useState(false);
  const { t } = useI18n();
  const isPortrait = useIsPortrait();
  const isCompactGame = useIsCompactGame();
  const isLandscapeMenu = isCompactGame && !isPortrait;
  const muteId = useId();
  const musicVolumeId = useId();
  const sfxVolumeId = useId();

  // Atualiza estados quando o diálogo abre
  useEffect(() => {
    if (isOpen) {
      setMusicVolume(audioManager.getMusicVolume());
      setSfxVolume(audioManager.getSfxVolume());
      setIsMuted(audioManager.getMuted());
    }
  }, [isOpen]);

  const handleMusicVolumeChange = (value: number[]) => {
    const newVolume = value[0];
    setMusicVolume(newVolume);
    audioManager.setMusicVolume(newVolume);
  };

  const handleSfxVolumeChange = (value: number[]) => {
    const newVolume = value[0];
    setSfxVolume(newVolume);
    audioManager.setSfxVolume(newVolume);
  };

  const handleMuteToggle = () => {
    const newMuted = !isMuted;
    setIsMuted(newMuted);
    audioManager.setMuted(newMuted);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={t("settings.volumeLabel")}
        >
          {isMuted ? (
            <VolumeX className="h-5 w-5" />
          ) : (
            <Volume2 className="h-5 w-5" />
          )}
        </Button>
      </DialogTrigger>
      <DialogContent
        className={cn(
          "max-h-[90dvh] w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-2xl p-4 sm:max-w-sm",
          isLandscapeMenu && "max-h-[min(92dvh,22rem)] w-[min(96vw,24rem)] p-3 gap-2"
        )}
      >
        <DialogHeader className={cn(isLandscapeMenu && "pr-6")}>
          <DialogTitle className={cn(isLandscapeMenu && "text-base")}>{t("settings.sound")}</DialogTitle>
        </DialogHeader>
        <div className={cn(isLandscapeMenu ? "space-y-3 py-1" : "space-y-5 py-2")}>
          {/* Controle de Mute */}
          <label htmlFor={muteId} className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium">{t("settings.sound")}</span>
            <Button
              id={muteId}
              variant="outline"
              size="sm"
              onClick={handleMuteToggle}
              className="flex items-center gap-2"
            >
              {isMuted ? (
                <>
                  <VolumeX className="h-4 w-4" />
                  {t("settings.unmute")}
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4" />
                  {t("settings.mute")}
                </>
              )}
            </Button>
          </label>

          <label htmlFor={hapticsId} className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium">{t("settings.vibration")}</span>
            <Button id={hapticsId} variant="outline" size="sm" onClick={toggleHaptics} aria-pressed={haptics}>
              {haptics ? t("settings.on") : t("settings.off")}
            </Button>
          </label>

          {/* Volume da Música */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label id={`${musicVolumeId}-label`} htmlFor={musicVolumeId} className="text-sm font-medium">{t("settings.musicVolume")}</label>
              <span className="text-sm text-muted-foreground">
                {Math.round(musicVolume * 100)}%
              </span>
            </div>
            <Slider
              id={musicVolumeId}
              aria-labelledby={`${musicVolumeId}-label`}
              value={[musicVolume]}
              onValueChange={handleMusicVolumeChange}
              max={1}
              min={0}
              step={0.01}
              disabled={isMuted}
              className="w-full"
            />
          </div>

          {/* Volume dos Efeitos Sonoros */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label id={`${sfxVolumeId}-label`} htmlFor={sfxVolumeId} className="text-sm font-medium">{t("settings.sfxVolume")}</label>
              <span className="text-sm text-muted-foreground">
                {Math.round(sfxVolume * 100)}%
              </span>
            </div>
            <Slider
              id={sfxVolumeId}
              aria-labelledby={`${sfxVolumeId}-label`}
              value={[sfxVolume]}
              onValueChange={handleSfxVolumeChange}
              max={1}
              min={0}
              step={0.01}
              disabled={isMuted}
              className="w-full"
            />
          </div>

        </div>
      </DialogContent>
    </Dialog>
  );
}
