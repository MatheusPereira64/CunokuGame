import { motion, useReducedMotionConfig } from "framer-motion";
import { useLayoutEffect, useRef, useState } from "react";
import { useLatest } from "./useLatest";
import { PlayingCard } from "../PlayingCard";
import { useI18n } from "@/contexts/i18n-context";
import { SWAP_COLORS } from "@/components/game/swapHighlight";
import { holdSlot, releaseSlot, slotKey } from "./tableHold";
import { arcControl, stillSwapFrame, swapFrame, swapLandsAt, swapLeavesAt, type CardBox } from "./swapMotion";
import { SwapAnimationData, BaseAnimationProps, DEFAULT_DURATIONS, Position } from "./types";

interface CardSwapAnimationProps extends BaseAnimationProps {
  data: SwapAnimationData;
  playerId?: string;
}

/** Sem a carta na tela para medir, usa o tamanho das cartas dos assentos. */
const FALLBACK = { width: 48, height: 68 };

/** Mede a carta na hora: a mão se rearruma no meio da jogada e a posição antiga erraria o lugar. */
function measureCard(playerId: string, index: number, fallback: Position): CardBox {
  const slot = document.querySelector(`[data-card-target="${CSS.escape(playerId)}:${index}"]`);
  const rect = (slot?.querySelector('[role="img"]') ?? slot)?.getBoundingClientRect();
  if (!rect?.width) return { ...fallback, ...FALLBACK };
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, width: rect.width, height: rect.height };
}

/** O aviso da troca cobre a linha "Vez de…" da barra de cima, em vez de tapar metade dela. */
function measureStatus() {
  const rect = document.querySelector("[data-turn-status]")?.getBoundingClientRect();
  if (!rect?.width) return { left: window.innerWidth / 2, top: 24, minWidth: 0, maxWidth: window.innerWidth * 0.9, bottom: 48 };
  const center = rect.left + rect.width / 2;
  const room = 2 * Math.min(window.innerWidth - 8 - center, center - 8);
  return { left: center, top: rect.top + rect.height / 2, minWidth: rect.width + 8, maxWidth: room, bottom: rect.bottom };
}

/**
 * Troca: cada carta levanta do lugar, voa pelo seu arco e pousa no lugar da outra, uma logo depois da outra.
 * Durante o voo os dois lugares ficam vazios, na cor da carta que vai chegar, e a etiqueta diz de quem ela era.
 * Ao pousar, a carta de verdade aparece no mesmo ponto, já com o destaque que continua na mesa.
 */
export function CardSwapAnimation({ data, onComplete, duration = DEFAULT_DURATIONS.swap, playerId }: CardSwapAnimationProps) {
  const { t } = useI18n();
  const still = useReducedMotionConfig() ?? false;
  const { player1Id, player2Id, player1CardIndex, player2CardIndex } = data;
  // Medidas antes de o destaque levantar as cartas da mesa
  const [first] = useState(() => measureCard(player1Id, player1CardIndex, data.player1Position));
  const [second] = useState(() => measureCard(player2Id, player2CardIndex, data.player2Position));
  const [{ bottom: tableTop, ...status }] = useState(measureStatus);
  // Carta voadora desenhada no maior tamanho e só reduzida: ampliar deixaria borrada
  const size = { width: Math.max(first.width, second.width), height: Math.max(first.height, second.height) };
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const shadows = useRef<(HTMLDivElement | null)[]>([]);
  const trails = useRef<(SVGPathElement | null)[]>([]);
  const tags = useRef<(HTMLSpanElement | null)[]>([]);
  const slots = useRef<(HTMLDivElement | null)[]>([]);
  const onCompleteRef = useLatest(onComplete);
  const dataRef = useLatest(data);

  const owner = (id: string, name: string) => (id === playerId ? t("waiting.you") : name);
  const flights = [
    { from: first, to: second, color: SWAP_COLORS.toSecond, owner: owner(player1Id, data.player1Name), number: player2CardIndex + 1 },
    { from: second, to: first, color: SWAP_COLORS.toFirst, owner: owner(player2Id, data.player2Name), number: player1CardIndex + 1 },
  ];

  useLayoutEffect(() => {
    // Destino de cada carta: a primeira vai para o lugar do segundo jogador
    const targets = [
      { id: player2Id, index: player2CardIndex, origin: first, fallback: second },
      { id: player1Id, index: player1CardIndex, origin: second, fallback: first },
    ];
    const keys = targets.map((target) => slotKey(target.id, target.index));
    keys.forEach((key) => holdSlot(key, duration + 500));
    dataRef.current.onStart?.();

    // O arco é escolhido uma vez: a mesa pode se mexer durante o voo, e trocar de lado no meio daria um salto
    const reach = size.height / 2 + 10;
    const limits = { top: tableTop + reach, bottom: window.innerHeight - reach };
    const controls = targets.map((target) => arcControl(target.origin, target.fallback, limits));

    const startedAt = performance.now();
    let raf = 0;
    // Só transform e opacity mudam: o celular move a carta sem redesenhar a mesa
    const draw = () => {
      const progress = Math.min(1, (performance.now() - startedAt) / duration);
      targets.forEach((target, i) => {
        const order = i as 0 | 1;
        const to = measureCard(target.id, target.index, target.fallback);
        const frame = still
          ? stillSwapFrame(target.origin, to, progress, order)
          : swapFrame(target.origin, to, progress, order, controls[i]);
        const card = cards.current[i];
        if (card) {
          const scale = (frame.width / size.width) * frame.scale;
          card.style.transform = `translate3d(${frame.x - size.width / 2}px, ${frame.y - size.height / 2}px, 0) rotate(${frame.rotate}deg) scale(${scale})`;
          card.style.opacity = String(frame.opacity);
          // O nome fica sempre do mesmo tamanho, abaixo da carta quando cabe na tela
          const tag = tags.current[i];
          const room = window.innerHeight - (frame.y + (size.height * scale) / 2) - 6;
          const drop = Math.max(0, Math.min(18, room));
          if (tag) tag.style.transform = `translate(-50%, ${drop / scale}px) scale(${1 / scale})`;
        }
        const shadow = shadows.current[i];
        if (shadow) shadow.style.opacity = String(frame.air);
        const trail = trails.current[i];
        if (trail) {
          const { x, y } = target.origin;
          trail.setAttribute("d", `M ${x} ${y} Q ${frame.control.x} ${frame.control.y} ${to.x} ${to.y}`);
          trail.style.strokeDasharray = `${frame.tail} 2`;
          trail.style.strokeDashoffset = String(frame.tail - frame.travel);
          trail.style.opacity = frame.tail > 0.01 ? "0.8" : "0";
        }
        const slot = slots.current[i];
        // O lugar vazio aparece quando a outra carta sai dele
        const emptied = (progress - swapLeavesAt((1 - i) as 0 | 1, still)) / 0.08;
        if (slot) slot.style.opacity = progress >= swapLandsAt(order) ? "0" : String(Math.min(1, Math.max(0, emptied)));
      });
      if (progress < 1) raf = requestAnimationFrame(draw);
    };
    draw();

    const timers = keys.map((key, i) => setTimeout(() => releaseSlot(key), duration * swapLandsAt(i as 0 | 1)));
    timers.push(setTimeout(() => onCompleteRef.current(), duration));
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      keys.forEach(releaseSlot);
    };
  }, [duration, still, first, second, size.width, size.height, tableTop, player1Id, player2Id, player1CardIndex, player2CardIndex, dataRef, onCompleteRef]);

  const label = (id: string, name: string, index: number) =>
    id === playerId
      ? t("game.swapMyCard", { card: String(index + 1) })
      : t("game.swapCardOf", { card: String(index + 1), player: name });

  return (
    <div className="fixed inset-0 pointer-events-none z-[9999] overflow-hidden" data-card-swap>
      {flights.map(({ to, color, number }, i) => (
        <div
          key={i}
          ref={(el) => void (slots.current[i] = el)}
          className="absolute rounded-lg border-2 border-dashed"
          style={{ left: to.x - to.width / 2, top: to.y - to.height / 2, width: to.width, height: to.height, borderColor: color, backgroundColor: "rgba(0,0,0,0.45)", opacity: 0 }}
        >
          <span
            className="absolute -top-2 left-1/2 flex h-5 min-w-5 -translate-x-1/2 items-center justify-center rounded-full px-1 text-[11px] font-black text-black shadow"
            style={{ backgroundColor: color }}
          >
            {number}
          </span>
        </div>
      ))}

      {!still && (
        <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
          {flights.map(({ color }, i) => (
            <path
              key={i}
              ref={(el) => void (trails.current[i] = el)}
              pathLength={1}
              fill="none"
              stroke={color}
              strokeWidth={4}
              style={{ opacity: 0 }}
            />
          ))}
        </svg>
      )}

      {flights.map(({ color, owner: name }, i) => (
        <div
          key={i}
          ref={(el) => void (cards.current[i] = el)}
          className="absolute left-0 top-0 will-change-transform"
          style={size}
        >
          <div
            ref={(el) => void (shadows.current[i] = el)}
            className="absolute inset-0 rounded-lg"
            style={{ boxShadow: "0 16px 26px 4px rgba(0,0,0,0.6)", opacity: 0 }}
          />
          <div className="absolute inset-0 rounded-lg" style={{ boxShadow: `0 0 0 3px ${color}, 0 0 14px 2px ${color}` }}>
            <PlayingCard hidden animate={false} className="!h-full !w-full" />
          </div>
          <span
            ref={(el) => void (tags.current[i] = el)}
            className="absolute -bottom-1 left-1/2 max-w-[6.5rem] origin-bottom truncate rounded-full px-2 text-[11px] font-bold leading-[18px] text-black shadow"
            style={{ backgroundColor: color }}
          >
            {name}
          </span>
        </div>
      ))}

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 1, 0] }}
        transition={{ duration: duration / 1000, times: [0, 0.08, 0.92, 1] }}
        className="absolute -translate-x-1/2 -translate-y-1/2 truncate rounded-full border border-white/25 bg-neutral-950 px-4 py-1.5 text-center text-xs font-bold text-white shadow-lg lg:text-sm"
        style={status}
      >
        <span style={{ color: SWAP_COLORS.toSecond }}>{label(player1Id, data.player1Name, player1CardIndex)}</span>
        <span className="mx-2">⇄</span>
        <span style={{ color: SWAP_COLORS.toFirst }}>{label(player2Id, data.player2Name, player2CardIndex)}</span>
      </motion.div>
    </div>
  );
}
