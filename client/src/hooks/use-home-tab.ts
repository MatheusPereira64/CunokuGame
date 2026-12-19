import { useLocation, useSearch } from "wouter";

export const HOME_TABS = ["play", "social", "collection", "profile"] as const;
export type HomeTab = (typeof HOME_TABS)[number];

const isHomeTab = (value: string | null): value is HomeTab => (HOME_TABS as readonly (string | null)[]).includes(value);

/**
 * Aba do menu inicial guardada no endereço (?tab=social): o voltar do navegador
 * e o do Android levam de volta ao Jogar em vez de fechar o app.
 */
export function useHomeTab(): [HomeTab, (next: HomeTab) => void] {
  const search = useSearch();
  const [, setLocation] = useLocation();
  const raw = new URLSearchParams(search).get("tab");
  const tab: HomeTab = isHomeTab(raw) ? raw : "play";

  const go = (next: HomeTab) => {
    if (next === tab) return;
    const cameFromPlay = (window.history.state as { fromPlay?: boolean } | null)?.fromPlay === true;
    if (next === "play") {
      // Volta pelo histórico quando a aba foi aberta a partir do Jogar: assim não sobra entrada repetida
      if (cameFromPlay) window.history.back();
      else setLocation("/", { replace: true });
      return;
    }
    // Do Jogar para uma aba empilha uma entrada; entre abas só troca a atual
    setLocation(`/?tab=${next}`, { replace: tab !== "play", state: { fromPlay: tab === "play" || cameFromPlay } });
  };

  return [tab, go];
}
