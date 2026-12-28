import { SlidersHorizontal } from 'lucide-react';
import type { ClientModule } from '../types/prism';
import { evaluateCompatibility } from '../utils/prismLogic';
import { ModuleIcon } from './ModuleIcon';
import { ToggleSwitch } from './ToggleSwitch';

interface ModuleCardProps {
  module: ClientModule;
  targetBedrockVersion: string;
  onToggle: (id: string, enabled: boolean) => void;
  onConfigure: (module: ClientModule) => void;
  compact?: boolean;
}

const COMPAT_LABEL: Record<string, string> = {
  supported: 'Supported',
  experimental: 'Experimental',
  restricted: 'Private worlds',
};

const COMPAT_COLOR: Record<string, string> = {
  supported: 'text-emerald-400',
  experimental: 'text-amber-300',
  restricted: 'text-sky-300',
};

export function ModuleCard({
  module,
  targetBedrockVersion,
  onToggle,
  onConfigure,
  compact = false,
}: ModuleCardProps) {
  const compat = evaluateCompatibility(
    targetBedrockVersion,
    module.minBedrockVersion,
    module.compatibility
  );

  return (
    <div
      className={`group rounded-2xl border transition-all duration-200 ${
        compact ? 'p-3.5' : 'p-4'
      }`}
      style={{
        background: module.enabled
          ? 'linear-gradient(135deg, rgba(16, 24, 38, 0.96) 0%, rgba(15, 22, 36, 0.92) 100%)'
          : 'rgba(15, 19, 28, 0.78)',
        borderColor: module.enabled ? 'var(--prism-accent-border)' : 'rgba(255,255,255,0.08)',
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onConfigure(module)}
          className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--prism-accent)] rounded-lg"
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border transition-colors"
            style={{
              backgroundColor: module.enabled ? 'var(--prism-accent-soft)' : 'rgba(255,255,255,0.04)',
              borderColor: module.enabled ? 'var(--prism-accent-border)' : 'rgba(255,255,255,0.08)',
              color: module.enabled ? 'var(--prism-accent)' : '#94a3b8',
            }}
          >
            <ModuleIcon name={module.icon} className="w-[18px] h-[18px]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-white truncate leading-snug">
              {module.name}
            </h3>
            <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-0.5">
              <span className={COMPAT_COLOR[compat.level]}>{COMPAT_LABEL[compat.level]}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize truncate">{module.category}</span>
            </div>
          </div>
        </button>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => onConfigure(module)}
            aria-label={`Configure ${module.name}`}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          <ToggleSwitch
            checked={module.enabled}
            onChange={(next) => onToggle(module.id, next)}
            label={`Toggle ${module.name}`}
          />
        </div>
      </div>

      {!compact && (
        <p className="mt-3 text-[13px] leading-relaxed text-slate-400 line-clamp-2">
          {module.description}
        </p>
      )}
    </div>
  );
}
