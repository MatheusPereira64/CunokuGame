import { useSyncExternalStore } from "react";

/**
 * Cartas da própria mão que o jogador está espiando agora (7 ou 8), pelo id da carta.
 * O estado da mesa guarda em knownCards que a carta já foi vista, mas a face só fica
 * à mostra durante a espiada; depois volta ao verso e o jogador precisa lembrar.
 */
let peeking: ReadonlySet<string> = new Set();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const listeners = new Set<() => void>();

function update(next: ReadonlySet<string>) {
  peeking = next;
  listeners.forEach((listener) => listener());
}

/** Mostra a face da carta por `durationMs`; espiar de novo recomeça a contagem. */
export function startOwnPeek(cardId: string, durationMs: number) {
  const previous = timers.get(cardId);
  if (previous) clearTimeout(previous);
  timers.set(
    cardId,
    setTimeout(() => {
      timers.delete(cardId);
      const next = new Set(peeking);
      next.delete(cardId);
      update(next);
    }, durationMs),
  );
  if (!peeking.has(cardId)) update(new Set(peeking).add(cardId));
}

/** Esconde tudo de novo (ao sair da mesa ou começar outra partida). */
export function clearOwnPeeks() {
  timers.forEach((timer) => clearTimeout(timer));
  timers.clear();
  if (peeking.size > 0) update(new Set());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Cartas sendo espiadas agora (fora do React, para testes e lógica). */
export function ownPeeksNow(): ReadonlySet<string> {
  return peeking;
}

export function useOwnPeeks(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, ownPeeksNow, ownPeeksNow);
}
