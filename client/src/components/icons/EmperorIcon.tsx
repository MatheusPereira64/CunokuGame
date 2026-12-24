/**
 * Imperador chinês desenhado para o jogo: a coroa de tábua com fios de contas (mianguan), rosto e
 * barba. Usa só currentColor, como o BruteIcon: a pele é a cor do destaque em tom mais claro.
 */
export function EmperorIcon({ className }: { className?: string; strokeWidth?: string | number }) {
  return (
    <svg viewBox="0 0 512 512" fill="currentColor" className={className} aria-hidden="true">
      {/* Pele */}
      <path opacity={0.4} d="M112 190h288v116c0 92-58 156-144 156s-144-64-144-156z" />
      {/* Tábua larga e base da coroa */}
      <path d="M12 58 60 18h392l48 40v32H12z" />
      <path d="M112 104h288v92c-46 18-94 26-144 26s-98-8-144-26z" />
      <circle cx="256" cy="158" r="28" fill="#fff" opacity={0.75} />
      {/* Fios de contas nas pontas da tábua */}
      {[44, 468].map((x) => (
        <g key={x}>
          <path d={`M${x - 5} 90h10v190h-10z`} />
          {[132, 184, 236, 288].map((y) => (
            <circle key={y} cx={x} cy={y} r="20" />
          ))}
        </g>
      ))}
      {/* Sobrancelhas e olhos */}
      <path d="M142 272c28-20 62-22 92-6v22c-32-12-62-10-92 8z" />
      <path d="M370 272c-28-20-62-22-92-6v22c32-12 62-10 92 8z" />
      <ellipse cx="192" cy="314" rx="22" ry="13" />
      <ellipse cx="320" cy="314" rx="22" ry="13" />
      {/* Bigode longo e barba */}
      <path d="M256 368c-42-16-88 0-108 38-12 24-14 56-10 90 14-48 34-78 66-90 20-8 36-8 52-8s32 0 52 8c32 12 52 42 66 90 4-34 2-66-10-90-20-38-66-54-108-38z" />
      <path d="M216 424c26 10 54 10 80 0 4 32-10 62-40 84-30-22-44-52-40-84z" />
    </svg>
  );
}
