import { useSyncExternalStore } from "react";
import { loadTableTheme, subscribeTableTheme, type TableMatId } from "@/lib/tableTheme";

/** Posições fixas (sem sorteio a cada desenho): a neve não pula quando a mesa se atualiza. */
const FLAKES = Array.from({ length: 26 }, (_, i) => ({
  left: (i * 41 + 7) % 100,
  size: 3 + ((i * 7) % 5),
  seconds: 11 + ((i * 5) % 9),
  delay: -((i * 3.7) % 19),
  opacity: 0.4 + ((i * 3) % 5) * 0.1,
}));

/** Neve da mesa de Natal: fica atrás das cartas, não recebe toque e só mexe transform. */
export function Snowfall({ mat }: { mat: TableMatId }) {
  const { snow } = useSyncExternalStore(subscribeTableTheme, loadTableTheme, loadTableTheme);
  if (mat !== "natal" || !snow) return null;
  return (
    <div className="snowfall" aria-hidden="true" data-testid="snowfall">
      {FLAKES.map((f) => (
        <span key={f.left} style={{ left: `${f.left}%`, opacity: f.opacity, animationDuration: `${f.seconds}s`, animationDelay: `${f.delay}s` }}>
          <i style={{ width: f.size, height: f.size, animationDelay: `${f.delay}s` }} />
        </span>
      ))}
    </div>
  );
}
