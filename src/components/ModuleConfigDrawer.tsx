import { AlertTriangle, CheckCircle2, ShieldAlert, X } from 'lucide-react';
import type { ClientModule } from '../types/prism';
import { evaluateCompatibility } from '../utils/prismLogic';
import { ModuleIcon } from './ModuleIcon';
import { ToggleSwitch } from './ToggleSwitch';

interface ModuleConfigDrawerProps {
  module: ClientModule | null;
  targetBedrockVersion: string;
  onClose: () => void;
  onToggle: (id: string, enabled: boolean) => void;
  onUpdateSetting: (id: string, key: string, value: number | boolean | string) => void;
}

export function ModuleConfigDrawer({
  module,
  targetBedrockVersion,
  onClose,
  onToggle,
  onUpdateSetting,
}: ModuleConfigDrawerProps) {
  if (!module) return null;

  const compat = evaluateCompatibility(
    targetBedrockVersion,
    module.minBedrockVersion,
    module.compatibility
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${module.name} configuration`}
    >
      <div
        className="w-full max-w-md h-full bg-[#0C1018] border-l border-white/[0.1] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center border shrink-0"
              style={{
                backgroundColor: 'var(--prism-accent-soft)',
                borderColor: 'var(--prism-accent-border)',
                color: 'var(--prism-accent)',
              }}
            >
              <ModuleIcon name={module.icon} className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-white truncate">
                {module.name}
              </h2>
              <div className="text-xs text-slate-400 capitalize">
                {module.category} · Min Bedrock {module.minBedrockVersion}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close configuration"
            className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          <div className="flex items-center justify-between rounded-xl bg-white/[0.03] border border-white/[0.08] px-4 py-3">
            <div>
              <div className="text-sm font-medium text-white">Module State</div>
              <div className="text-xs text-slate-400">
                {module.enabled ? 'Active in current profile' : 'Inactive'}
              </div>
            </div>
            <ToggleSwitch
              checked={module.enabled}
              onChange={(next) => onToggle(module.id, next)}
              label={`Enable ${module.name}`}
            />
          </div>

          <p className="text-sm leading-relaxed text-slate-300">{module.description}</p>

          {/* Compatibility disclosure */}
          <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold">
              {compat.level === 'supported' && (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span className="text-emerald-300">Supported on Bedrock {targetBedrockVersion}</span>
                </>
              )}
              {compat.level === 'experimental' && (
                <>
                  <AlertTriangle className="w-4 h-4 text-amber-300" />
                  <span className="text-amber-200">Experimental integration</span>
                </>
              )}
              {compat.level === 'restricted' && (
                <>
                  <ShieldAlert className="w-4 h-4 text-sky-300" />
                  <span className="text-sky-200">Private or authorized worlds only</span>
                </>
              )}
            </div>
            <p className="text-xs leading-relaxed text-slate-400">{module.compatibilityNote}</p>
            <div className="text-[11px] text-slate-500 pt-1">
              Mechanism: <span className="text-slate-300">{module.mechanism}</span>
            </div>
          </div>

          {/* Controls */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-white">Configuration</h3>
            {module.settings.map((opt) => (
              <div
                key={opt.key}
                className="rounded-xl bg-white/[0.025] border border-white/[0.07] p-4 space-y-2.5"
              >
                {opt.type === 'slider' && (
                  <>
                    <div className="flex items-center justify-between text-sm">
                      <label htmlFor={`${module.id}-${opt.key}`} className="text-slate-200 font-medium">
                        {opt.label}
                      </label>
                      <span className="font-mono tabular-nums text-xs text-[var(--prism-accent)]">
                        {opt.value}
                        {opt.unit || ''}
                      </span>
                    </div>
                    <input
                      id={`${module.id}-${opt.key}`}
                      type="range"
                      className="prism-slider"
                      min={opt.min}
                      max={opt.max}
                      step={opt.step}
                      value={Number(opt.value)}
                      onChange={(e) => onUpdateSetting(module.id, opt.key, Number(e.target.value))}
                    />
                  </>
                )}

                {opt.type === 'toggle' && (
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-slate-200 font-medium">{opt.label}</span>
                    <ToggleSwitch
                      checked={Boolean(opt.value)}
                      onChange={(next) => onUpdateSetting(module.id, opt.key, next)}
                      label={opt.label}
                    />
                  </div>
                )}

                {opt.type === 'select' && opt.options && (
                  <div className="space-y-2">
                    <label htmlFor={`${module.id}-${opt.key}`} className="block text-sm text-slate-200 font-medium">
                      {opt.label}
                    </label>
                    <select
                      id={`${module.id}-${opt.key}`}
                      value={String(opt.value)}
                      onChange={(e) => onUpdateSetting(module.id, opt.key, e.target.value)}
                      className="w-full h-11 rounded-xl bg-[#090C13] border border-white/[0.12] px-3 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--prism-accent)]"
                    >
                      {opt.options.map((choice) => (
                        <option key={choice.value} value={choice.value}>
                          {choice.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {opt.type === 'color' && (
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor={`${module.id}-${opt.key}`} className="text-sm text-slate-200 font-medium">
                      {opt.label}
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-slate-400 uppercase">
                        {String(opt.value)}
                      </span>
                      <input
                        id={`${module.id}-${opt.key}`}
                        type="color"
                        value={String(opt.value)}
                        onChange={(e) => onUpdateSetting(module.id, opt.key, e.target.value)}
                        className="w-10 h-9 rounded-lg border border-white/[0.14] bg-transparent cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-white/[0.08] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-11 px-6 rounded-xl prism-gradient-btn text-sm font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
