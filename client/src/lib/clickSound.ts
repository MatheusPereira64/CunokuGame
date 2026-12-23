import { audioManager } from "@/utils/audioManager";

const CLICKABLE = 'button, a[href], [role="button"], [role="tab"], [role="option"], [role="menuitem"], input[type="checkbox"], input[type="radio"]';
/** Marca o que já faz o próprio som ao ser tocado (cartas, baralho, reações). */
const OWN_SOUND = "[data-own-sound]";

/** Clique discreto em qualquer botão do jogo. Um ouvinte só, para nenhum botão novo ficar de fora. */
export function startClickSounds(): void {
  document.addEventListener(
    "click",
    (event) => {
      // Cliques feitos pelo próprio código não são toques
      if (!event.isTrusted || !(event.target instanceof Element)) return;
      const target = event.target.closest(CLICKABLE);
      if (!target || target.closest(OWN_SOUND) || target.getAttribute("aria-disabled") === "true") return;
      audioManager.playArcade("button");
    },
    { capture: true },
  );
}
