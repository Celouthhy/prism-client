import { useId } from 'react';

export function PrismLogo({ className = 'w-8 h-8' }: { className?: string }) {
  const gradId = useId();
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--prism-accent)" />
          <stop offset="100%" stopColor="var(--prism-accent-2)" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="32"
        height="32"
        rx="9"
        fill="rgba(255,255,255,0.04)"
        stroke={`url(#${gradId})`}
        strokeWidth="1.5"
      />
      <path
        d="M18 7L27.5 24.5H8.5L18 7Z"
        fill={`url(#${gradId})`}
        fillOpacity="0.22"
        stroke={`url(#${gradId})`}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M18 7V24.5M18 16L27.5 24.5M18 16L8.5 24.5"
        stroke="#FFFFFF"
        strokeOpacity="0.6"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
    </svg>
  );
}
