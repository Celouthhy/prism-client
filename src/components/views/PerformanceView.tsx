import { Cpu, Download, Info, Trash2 } from 'lucide-react';
import { PERFORMANCE_PRESET_CONFIG } from '../../data/defaults';
import type { PerformanceConfig, PerformancePresetId } from '../../types/prism';
import type { DeviceDiagnostics } from '../../utils/deviceInfo';
import { formatBytes } from '../../utils/prismLogic';
import { ToggleSwitch } from '../ToggleSwitch';

interface PerformanceViewProps {
  performance: PerformanceConfig;
  diagnostics: DeviceDiagnostics;
  storageBytes: number;
  storageKeyCount: number;
  onUpdatePerformance: (next: PerformanceConfig) => void;
  onExportPerformancePack: () => void;
  onClearCache: () => void;
}

const PRESETS: { id: PerformancePresetId; name: string; desc: string }[] = [
  {
    id: 'max_performance',
    name: 'Maximum Performance',
    desc: 'Trims heavy particles, static flipbooks, and lowers chunk target for smoother thermals.',
  },
  {
    id: 'balanced',
    name: 'Balanced',
    desc: 'Keeps vanilla clarity while toning down entity shadows.',
  },
  {
    id: 'enhanced_visuals',
    name: 'Enhanced Visuals',
    desc: 'Full particles and higher chunk target for flagship devices.',
  },
  {
    id: 'custom',
    name: 'Custom',
    desc: 'Tune individual resource pack reduction switches manually.',
  },
];

export function PerformanceView({
  performance,
  diagnostics,
  storageBytes,
  storageKeyCount,
  onUpdatePerformance,
  onExportPerformancePack,
  onClearCache,
}: PerformanceViewProps) {
  const selectPreset = (id: PerformancePresetId) => {
    if (id === 'custom') {
      onUpdatePerformance({ ...performance, preset: 'custom' });
      return;
    }
    onUpdatePerformance({
      preset: id,
      ...PERFORMANCE_PRESET_CONFIG[id],
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Performance Center
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Hardware-aware graphics recommendations and lightweight Bedrock resource pack tuning.
          </p>
        </div>

        <button
          type="button"
          onClick={onExportPerformancePack}
          className="h-11 px-5 rounded-xl prism-gradient-btn font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>Export Lite .mcpack</span>
        </button>
      </div>

      {/* Honest Device Specs Strip */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-5 space-y-4">
        <div className="flex items-center gap-2 text-white">
          <Cpu className="w-4 h-4 text-[var(--prism-accent)]" />
          <h2 className="font-display text-base font-semibold">Detected Device Profile</h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <div className="text-xs text-slate-400">Platform</div>
            <div className="text-sm font-semibold text-white mt-1">{diagnostics.platformLabel}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Logical CPU Cores</div>
            <div className="text-sm font-semibold text-white mt-1 font-mono tabular-nums">
              {diagnostics.cpuCores ?? 'Unavailable'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Reported Memory</div>
            <div className="text-sm font-semibold text-white mt-1 font-mono tabular-nums">
              {diagnostics.memoryGb ? `${diagnostics.memoryGb} GB` : 'Hidden by browser'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Display / DPR</div>
            <div className="text-sm font-semibold text-white mt-1 font-mono tabular-nums">
              {diagnostics.screenResolution} ({diagnostics.pixelRatio}x)
            </div>
          </div>
        </div>

        {diagnostics.webglRenderer && (
          <div className="text-xs text-slate-400 pt-2 border-t border-white/[0.06] truncate">
            Renderer: <span className="text-slate-300 font-mono">{diagnostics.webglRenderer}</span>
          </div>
        )}

        <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3.5 flex items-start gap-2.5 text-xs text-slate-300 leading-relaxed">
          <Info className="w-4 h-4 text-[var(--prism-accent)] shrink-0 mt-0.5" />
          <span>
            Suggested Bedrock tier: <strong className="text-white">{diagnostics.recommendedBedrockTier}</strong>{' '}
            ({diagnostics.recommendedChunks} chunks render distance). PRISM never runs fake RAM
            cleaners, modifies Minecraft memory, or promises unverified FPS gains.
          </span>
        </div>
      </section>

      {/* Presets */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-white">Performance Presets</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {PRESETS.map((p) => {
            const active = performance.preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPreset(p.id)}
                className={`text-left p-4 rounded-2xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-white/[0.07] border-[var(--prism-accent-border)]'
                    : 'bg-[#0F131C]/80 border-white/[0.08] hover:border-white/[0.16]'
                }`}
              >
                <div className="text-sm font-semibold text-white">{p.name}</div>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{p.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Optimization switches & workspace cache */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-5 space-y-4">
          <h2 className="font-display text-lg font-semibold text-white">Resource Pack Overrides</h2>

          <div className="divide-y divide-white/[0.07]">
            {[
              {
                key: 'reduceParticles',
                label: 'Reduce Particle Effects',
                desc: 'Replaces heavy smoke and explosion sprites with minimal textures.',
              },
              {
                key: 'reduceAnimations',
                label: 'Reduce Flipbook Animations',
                desc: 'Pauses animated water, lava, and foliage textures to lower texture upload load.',
              },
              {
                key: 'simplifyWater',
                label: 'Simplify Water Shading',
                desc: 'Uses clean low-transparency water surfaces for older mobile GPUs.',
              },
              {
                key: 'disableWeatherOverlay',
                label: 'Minimal Rain & Snow Overlay',
                desc: 'Lowers visual clutter during storms in the generated pack.',
              },
              {
                key: 'entityShadowReduction',
                label: 'Soften Entity Shadows',
                desc: 'Reduces heavy dark ground blob shadows under crowded mobs.',
              },
            ].map((item) => (
              <div key={item.key} className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-white">{item.label}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{item.desc}</div>
                </div>
                <ToggleSwitch
                  checked={Boolean(performance[item.key as keyof PerformanceConfig])}
                  onChange={(next) =>
                    onUpdatePerformance({
                      ...performance,
                      preset: 'custom',
                      [item.key]: next,
                    })
                  }
                  label={item.label}
                />
              </div>
            ))}
          </div>

          <div className="pt-2 space-y-2">
            <div className="flex justify-between text-xs">
              <label htmlFor="perf-chunks" className="text-slate-200 font-medium">
                Target Render Distance Recommendation
              </label>
              <span className="font-mono tabular-nums text-[var(--prism-accent)]">
                {performance.chunkDistanceTarget} chunks
              </span>
            </div>
            <input
              id="perf-chunks"
              type="range"
              className="prism-slider"
              min={4}
              max={16}
              value={performance.chunkDistanceTarget}
              onChange={(e) =>
                onUpdatePerformance({
                  ...performance,
                  preset: 'custom',
                  chunkDistanceTarget: Number(e.target.value),
                })
              }
            />
          </div>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-5 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-white">PRISM Workspace Storage</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Shows local browser storage occupied by your saved profiles, HUD coordinates, and pack
              metadata. Clearing it never touches Minecraft worlds.
            </p>
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Workspace data</span>
                <span className="font-mono tabular-nums text-white">{formatBytes(storageBytes)}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Stored keys</span>
                <span className="font-mono tabular-nums text-white">{storageKeyCount}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClearCache}
            className="w-full h-11 rounded-xl bg-white/[0.06] hover:bg-rose-500/15 border border-white/[0.1] hover:border-rose-500/35 text-sm font-medium text-slate-200 hover:text-rose-200 flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>Reset PRISM Workspace</span>
          </button>
        </section>
      </div>

      {/* Honest Bedrock Impact Breakdown */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-5 space-y-4">
        <div className="flex items-center gap-2 text-white">
          <Info className="w-4 h-4 text-[var(--prism-accent)]" />
          <h2 className="font-display text-base font-semibold">What Actually Affects Bedrock?</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="rounded-xl bg-emerald-500/[0.06] border border-emerald-500/20 p-4 space-y-1.5">
            <div className="font-semibold text-emerald-300">Works via Exported .mcpack</div>
            <p className="text-slate-300 leading-relaxed">
              Particle sprite reduction, flipbook animation overrides, low-fire overlay height,
              minimal rain/snow, and softened entity shadow textures apply inside Bedrock once
              imported under Global Resources.
            </p>
          </div>
          <div className="rounded-xl bg-cyan-500/[0.06] border border-cyan-500/20 p-4 space-y-1.5">
            <div className="font-semibold text-cyan-300">Apply in Bedrock Video Settings</div>
            <p className="text-slate-300 leading-relaxed">
              Render distance ({performance.chunkDistanceTarget} chunks recommended), Fancy Leaves,
              Beautiful Skies, and Smooth Lighting are controlled inside Minecraft&apos;s own
              Settings or <span className="font-mono">options.txt</span>.
            </p>
          </div>
          <div className="rounded-xl bg-amber-500/[0.06] border border-amber-500/20 p-4 space-y-1.5">
            <div className="font-semibold text-amber-300">Requires Verified Native Backend</div>
            <p className="text-slate-300 leading-relaxed">
              Live in-process FPS unlocking, dynamic render-scale overrides, and camera FOV hooks
              are not active without a verified <span className="font-mono">PrismCameraAdapter</span>{' '}
              backend (<span className="font-mono">NO_FOV_HOOK</span>).
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
