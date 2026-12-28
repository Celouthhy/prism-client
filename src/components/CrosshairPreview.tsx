import type { CrosshairConfig } from '../types/prism';

export function CrosshairPreview({ config }: { config: CrosshairConfig }) {
  const half = Math.max(4, config.size / 2);
  const gap = config.gap;
  const thick = config.thickness;
  const total = (half + gap) * 2 + 12;
  const c = total / 2;

  return (
    <svg
      width={total}
      height={total}
      viewBox={`0 0 ${total} ${total}`}
      style={{
        opacity: config.opacity / 100,
        filter: 'drop-shadow(0 0 2px rgba(0, 0, 0, 0.85))',
      }}
      aria-hidden="true"
    >
      {config.style === 'classic' && (
        <g fill={config.color}>
          <rect x={c - thick / 2} y={c - gap - half} width={thick} height={half} />
          <rect x={c - thick / 2} y={c + gap} width={thick} height={half} />
          <rect x={c - gap - half} y={c - thick / 2} width={half} height={thick} />
          <rect x={c + gap} y={c - thick / 2} width={half} height={thick} />
        </g>
      )}
      {config.style === 'dot' && (
        <circle cx={c} cy={c} r={Math.max(2, thick * 1.15)} fill={config.color} />
      )}
      {config.style === 'ring' && (
        <circle
          cx={c}
          cy={c}
          r={Math.max(5, gap + half * 0.65)}
          fill="none"
          stroke={config.color}
          strokeWidth={thick}
        />
      )}
      {config.style === 'brackets' && (
        <path
          d={`M ${c - half - gap + 4} ${c - half} H ${c - half - gap} V ${c + half} H ${c - half - gap + 4} M ${c + half + gap - 4} ${c - half} H ${c + half + gap} V ${c + half} H ${c + half + gap - 4}`}
          fill="none"
          stroke={config.color}
          strokeWidth={thick}
          strokeLinecap="square"
        />
      )}
      {config.style === 'prism' && (
        <polygon
          points={`${c},${c - half - gap * 0.5} ${c + half + gap * 0.5},${c} ${c},${c + half + gap * 0.5} ${c - half - gap * 0.5},${c}`}
          fill="none"
          stroke={config.color}
          strokeWidth={thick}
        />
      )}
      {config.centerDot && config.style !== 'dot' && (
        <circle cx={c} cy={c} r={Math.max(1.2, thick * 0.55)} fill={config.color} />
      )}
    </svg>
  );
}
