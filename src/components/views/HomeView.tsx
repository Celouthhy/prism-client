import {
  ArrowRight,
  Download,
  Play,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { ASSETS, VISUAL_PRESETS } from '../../data/defaults';
import type { ClientModule, ClientProfile, NavSection, StagedPack } from '../../types/prism';
import type { DeviceDiagnostics } from '../../utils/deviceInfo';
import { ModuleCard } from '../ModuleCard';

interface HomeViewProps {
  profile: ClientProfile;
  packs: StagedPack[];
  targetBedrockVersion: string;
  diagnostics: DeviceDiagnostics;
  lastLaunchTimestamp: string | null;
  onNavigate: (section: NavSection) => void;
  onOpenLaunch: () => void;
  onToggleModule: (id: string, enabled: boolean) => void;
  onConfigureModule: (mod: ClientModule) => void;
  onExportVisualPack: () => void;
}

export function HomeView({
  profile,
  packs,
  targetBedrockVersion,
  diagnostics,
  lastLaunchTimestamp,
  onNavigate,
  onOpenLaunch,
  onToggleModule,
  onConfigureModule,
  onExportVisualPack,
}: HomeViewProps) {
  const enabledCount = profile.modules.filter((m) => m.enabled).length;
  const supportedCount = profile.modules.filter((m) => m.compatibility === 'supported').length;
  const quickModules = profile.modules.filter((m) =>
    ['zoom', 'vibrant_mode', 'crosshair', 'entity_highlight', 'low_fire', 'particle_reducer'].includes(m.id)
  );
  const recentPacks = packs.slice(0, 3);

  const lastLaunchText = lastLaunchTimestamp
    ? new Date(lastLaunchTimestamp).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Not launched yet';

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="relative rounded-3xl overflow-hidden border border-white/[0.1] min-h-[290px] sm:min-h-[340px] flex items-end">
        <img
          src={ASSETS.heroLandscape}
          alt="Floating crystalline sky islands illuminated by aurora over a calm voxel lake"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(8,10,15,0.22) 0%, rgba(8,10,15,0.68) 55%, rgba(8,10,15,0.96) 100%)',
          }}
        />
        <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-200/90">
              <span>{diagnostics.platformLabel}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="font-mono tabular-nums">Bedrock {targetBedrockVersion}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>Profile: {profile.name}</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight text-white leading-[1.08] [text-wrap:balance]">
              Built for precision on Minecraft Bedrock.
            </h1>
            <p className="text-sm sm:text-[15px] text-slate-300 max-w-xl leading-relaxed">
              Customize modules, tune vibrant visuals, lay out your mobile HUD, and export real
              resource packs without touching your original worlds.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenLaunch}
              className="h-12 px-6 rounded-xl prism-gradient-btn font-semibold text-sm flex items-center gap-2 cursor-pointer transition-transform active:scale-[0.98] whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Launch Minecraft</span>
            </button>
            <button
              type="button"
              onClick={onExportVisualPack}
              className="h-12 px-5 rounded-xl bg-white/[0.1] hover:bg-white/[0.15] border border-white/[0.14] text-white font-medium text-sm flex items-center gap-2 backdrop-blur-md cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Export .mcpack</span>
            </button>
          </div>
        </div>
      </section>

      {/* Clean full-width 4-column summary strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-2xl overflow-hidden bg-white/[0.08] border border-white/[0.08]">
        <div className="bg-[#0E121B] p-4 sm:p-5">
          <div className="text-xs text-slate-400">Active Profile</div>
          <div className="font-display text-lg sm:text-xl font-semibold text-white mt-1 truncate">
            {profile.name}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {VISUAL_PRESETS.find((v) => v.id === profile.visuals.preset)?.name || 'Custom'}
          </div>
        </div>
        <div className="bg-[#0E121B] p-4 sm:p-5">
          <div className="text-xs text-slate-400">Enabled Modules</div>
          <div className="font-display text-lg sm:text-xl font-semibold text-white mt-1 font-mono tabular-nums">
            {enabledCount} / {profile.modules.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {supportedCount} standard API
          </div>
        </div>
        <div className="bg-[#0E121B] p-4 sm:p-5">
          <div className="text-xs text-slate-400">Hardware Tier</div>
          <div className="font-display text-lg sm:text-xl font-semibold text-white mt-1">
            {diagnostics.recommendedBedrockTier}
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {diagnostics.recommendedChunks} chunks suggested
          </div>
        </div>
        <div className="bg-[#0E121B] p-4 sm:p-5">
          <div className="text-xs text-slate-400">Safe Launch</div>
          <div className="font-display text-lg sm:text-xl font-semibold text-emerald-300 mt-1 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Protected</span>
          </div>
          <div className="text-xs text-slate-500 mt-1 truncate">
            {lastLaunchText}
          </div>
        </div>
      </section>

      {/* Quick Modules + Recent Workspace Packs */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 items-start">
        <section className="xl:col-span-2 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-white">Quick Modules</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Toggle features or open configuration directly for {profile.name}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('modules')}
              className="text-xs font-medium text-[var(--prism-accent)] hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>All modules</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {quickModules.map((mod) => (
              <ModuleCard
                key={mod.id}
                module={mod}
                targetBedrockVersion={targetBedrockVersion}
                onToggle={onToggleModule}
                onConfigure={onConfigureModule}
                compact
              />
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-white">Staged Packs</h2>
              <p className="text-xs text-slate-400 mt-0.5">Isolated workspace queue</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('packs')}
              className="text-xs font-medium text-[var(--prism-accent)] hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>Manage</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 divide-y divide-white/[0.07]">
            {recentPacks.map((pack) => (
              <div key={pack.id} className="p-3.5 flex items-center gap-3">
                <img
                  src={pack.manifest?.iconDataUrl || ASSETS.packEmblem}
                  alt={pack.name}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-xl object-cover border border-white/[0.1] shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-white truncate">{pack.name}</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    v{pack.version} · {pack.extension} ·{' '}
                    <span className={pack.enabledInWorkspace ? 'text-emerald-400' : 'text-slate-500'}>
                      {pack.enabledInWorkspace ? 'Queued' : 'Staged'}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/60 p-4 flex items-start gap-3">
            <Smartphone className="w-4 h-4 text-[var(--prism-accent)] shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed text-slate-400">
              {diagnostics.isAndroid
                ? 'Android environment detected. Export .mcpack files and tap them to import straight into official Minecraft Bedrock.'
                : 'Running in desktop/web mode. Build and inspect real .mcpack/.mcaddon files here, then transfer them to your Android device.'}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
