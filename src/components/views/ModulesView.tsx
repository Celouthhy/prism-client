import { useEffect, useMemo, useState } from 'react';
import {
  Code2,
  Download,
  FlaskConical,
  Layers,
  Search,
  Square,
  X,
} from 'lucide-react';
import type { ClientModule, ClientProfile, ModuleCategory } from '../../types/prism';
import { ModuleCard } from '../ModuleCard';
import { ModuleTestBench } from '../ModuleTestBench';
import {
  buildBehaviorScriptJs,
  buildOptionsPatchFromProfile,
  compileActiveModulesAddon,
  type CompiledAddonResult,
  summarizeCompiledModules,
} from '../../utils/moduleCompiler';
import {
  getAndroidOverlayStatus,
  startAndroidOverlay,
  stopAndroidOverlay,
} from '../../utils/nativeBridge';
import { triggerDownload } from '../../utils/packBuilder';
import { formatBytes } from '../../utils/prismLogic';

interface ModulesViewProps {
  profile: ClientProfile;
  modules: ClientModule[];
  targetBedrockVersion: string;
  onToggle: (id: string, enabled: boolean) => void;
  onConfigure: (mod: ClientModule) => void;
  onBulkSet: (category: ModuleCategory | 'all', enabled: boolean) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const CATEGORIES: { id: 'all' | ModuleCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'combat', label: 'Combat / Utility' },
  { id: 'visual', label: 'Visual' },
  { id: 'performance', label: 'Performance' },
  { id: 'hud', label: 'HUD' },
];

const LAYER_LABELS = {
  resource_pack: 'Resource Pack',
  script_api: 'Script API BP',
  android_overlay: 'Android Overlay',
  options_txt: 'options.txt',
} as const;

export function ModulesView({
  profile,
  modules,
  targetBedrockVersion,
  onToggle,
  onConfigure,
  onBulkSet,
  onNotify,
}: ModulesViewProps) {
  const [category, setCategory] = useState<'all' | ModuleCategory>('all');
  const [query, setQuery] = useState('');
  const [onlyEnabled, setOnlyEnabled] = useState(false);

  const [compiling, setCompiling] = useState(false);
  const [testBenchOpen, setTestBenchOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectTab, setInspectTab] = useState<'summary' | 'script' | 'options'>('summary');
  const [lastBuild, setLastBuild] = useState<CompiledAddonResult | null>(null);
  const [overlayActive, setOverlayActive] = useState(false);

  useEffect(() => {
    void getAndroidOverlayStatus().then((s) => setOverlayActive(s.active));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return modules.filter((m) => {
      if (category !== 'all' && m.category !== category) return false;
      if (onlyEnabled && !m.enabled) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [modules, category, query, onlyEnabled]);

  const activeCount = modules.filter((m) => m.enabled).length;
  const compiledEntries = useMemo(() => summarizeCompiledModules(profile), [profile]);
  const liveScriptPreview = useMemo(() => buildBehaviorScriptJs(profile), [profile]);
  const liveOptionsPatch = useMemo(() => buildOptionsPatchFromProfile(profile), [profile]);

  const handleBuildAddon = async () => {
    if (activeCount === 0) {
      onNotify('Enable at least one module before building an add-on.', 'info');
      return;
    }
    setCompiling(true);
    try {
      const built = await compileActiveModulesAddon(profile, targetBedrockVersion);
      setLastBuild(built);
      triggerDownload(built.blob, built.fileName);
      onNotify(
        `Built ${built.fileName} (${formatBytes(built.totalBytes)}) with ${built.rpFiles.length} RP + ${built.bpFiles.length} BP files.`,
        'success'
      );
    } catch {
      onNotify('Could not compile active modules .mcaddon archive.', 'error');
    } finally {
      setCompiling(false);
    }
  };

  const handleToggleOverlay = async () => {
    if (overlayActive) {
      const res = await stopAndroidOverlay();
      setOverlayActive(false);
      onNotify(res.message, 'info');
      return;
    }
    const res = await startAndroidOverlay({
      showCrosshair: modules.some((m) => m.id === 'crosshair' && m.enabled),
      showFps: modules.some((m) => m.id === 'hud_fps' && m.enabled),
      showZoomButton: profile.zoom.enabled && profile.zoom.showMobileButton,
      zoomLevel: profile.zoom.zoomLevel,
      zoomTransitionMs: profile.zoom.transitionMs,
      zoomSensitivityScale: profile.zoom.sensitivityScale,
      zoomMode: profile.zoom.holdMode,
      crosshairStyle: profile.crosshair.style,
      crosshairColor: profile.crosshair.color,
      crosshairSize: profile.crosshair.size,
      crosshairGap: profile.crosshair.gap,
      crosshairThickness: profile.crosshair.thickness,
      crosshairOpacity: profile.crosshair.opacity,
      centerDot: profile.crosshair.centerDot,
    });
    if (res.ok) {
      setOverlayActive(true);
      onNotify(res.message, 'success');
    } else {
      onNotify(res.message, res.needsPermission ? 'info' : 'info');
      if (!res.needsPermission) {
        setTestBenchOpen(true);
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Modules
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {activeCount} of {modules.length} active · Compiles to a real Bedrock <span className="font-mono text-slate-300">.mcaddon</span> (Resource Pack + <span className="font-mono text-slate-300">@minecraft/server</span> Script API) and native Android overlay.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search modules..."
            aria-label="Search modules"
            className="w-full h-11 pl-10 pr-9 rounded-xl bg-[#0F131C] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--prism-accent)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Real Runtime & Compiler Action Bar */}
      <section className="rounded-2xl border border-white/[0.1] bg-[#0F131C]/90 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-0.5 min-w-0">
          <div className="text-sm font-semibold text-white">
            Compile &amp; Run Active Modules ({profile.name})
          </div>
          <div className="text-xs text-slate-400">
            {lastBuild
              ? `Last build: ${lastBuild.fileName} (${formatBytes(lastBuild.totalBytes)} · ${lastBuild.rpFiles.length} RP, ${lastBuild.bpFiles.length} BP files)`
              : `Ready to build ${compiledEntries.length} enabled module(s) for Bedrock ${targetBedrockVersion}.`}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={compiling}
            onClick={() => void handleBuildAddon()}
            className="h-10 px-4 rounded-xl prism-gradient-btn text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{compiling ? 'Compiling...' : 'Build .mcaddon'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleOverlay()}
            className={`h-10 px-3.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              overlayActive
                ? 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                : 'bg-white/[0.06] hover:bg-white/[0.11] border-white/[0.12] text-white'
            }`}
          >
            {overlayActive ? <Square className="w-3.5 h-3.5 fill-current" /> : <Layers className="w-3.5 h-3.5 text-[var(--prism-accent)]" />}
            <span>{overlayActive ? 'Stop Overlay' : 'Android Overlay'}</span>
          </button>

          <button
            type="button"
            onClick={() => setTestBenchOpen((v) => !v)}
            className={`h-10 px-3.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              testBenchOpen
                ? 'bg-[var(--prism-accent-soft)] border-[var(--prism-accent-border)] text-white'
                : 'bg-white/[0.06] hover:bg-white/[0.11] border-white/[0.12] text-slate-200'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>{testBenchOpen ? 'Hide Test Bench' : 'Test Live'}</span>
          </button>

          <button
            type="button"
            onClick={() => setInspectorOpen((v) => !v)}
            className={`h-10 px-3.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              inspectorOpen
                ? 'bg-white/[0.14] border-white/[0.22] text-white'
                : 'bg-white/[0.06] hover:bg-white/[0.11] border-white/[0.12] text-slate-200'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Inspect Build</span>
          </button>
        </div>
      </section>

      {testBenchOpen && (
        <ModuleTestBench profile={profile} onClose={() => setTestBenchOpen(false)} />
      )}

      {inspectorOpen && (
        <section className="rounded-2xl border border-white/[0.1] bg-[#0B0F18] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#070A10] border border-white/[0.08]">
              {[
                { id: 'summary', label: `Active Modules (${compiledEntries.length})` },
                { id: 'script', label: 'BP/scripts/main.js' },
                { id: 'options', label: 'options_patch.txt' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInspectTab(t.id as 'summary' | 'script' | 'options')}
                  className={`px-3 h-8 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    inspectTab === t.id ? 'bg-white/[0.12] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setInspectorOpen(false)}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>

          {inspectTab === 'summary' && (
            <div className="divide-y divide-white/[0.07] max-h-72 overflow-y-auto">
              {compiledEntries.map((entry) => (
                <div key={entry.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-white">{entry.name}</div>
                    <div className="text-slate-400 mt-0.5">{entry.summary}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0 font-mono text-[11px] text-[var(--prism-accent)]">
                    {entry.layers.map((layer) => (
                      <span
                        key={layer}
                        className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/[0.08]"
                      >
                        {LAYER_LABELS[layer]}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {inspectTab === 'script' && (
            <pre className="rounded-xl bg-[#070A10] border border-white/[0.08] p-4 max-h-72 overflow-auto font-mono text-[11px] leading-relaxed text-slate-200">
              {liveScriptPreview}
            </pre>
          )}

          {inspectTab === 'options' && (
            <pre className="rounded-xl bg-[#070A10] border border-white/[0.08] p-4 max-h-72 overflow-auto font-mono text-xs leading-relaxed text-slate-200">
              {liveOptionsPatch}
            </pre>
          )}
        </section>
      )}

      {/* Category tabs + utility filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0F131C] border border-white/[0.08] overflow-x-auto">
          {CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-3.5 h-9 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-white/[0.1] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setOnlyEnabled((v) => !v)}
            className={`px-3.5 h-9 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              onlyEnabled
                ? 'bg-[var(--prism-accent-soft)] border-[var(--prism-accent-border)] text-white'
                : 'bg-[#0F131C] border-white/[0.08] text-slate-300 hover:text-white'
            }`}
          >
            Active only
          </button>
          <button
            type="button"
            onClick={() => onBulkSet(category, false)}
            className="px-3.5 h-9 rounded-lg text-xs font-medium bg-[#0F131C] border border-white/[0.08] text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
          >
            Disable shown
          </button>
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/60 p-10 text-center space-y-3">
          <div className="font-display text-lg font-semibold text-white">No modules match</div>
          <p className="text-sm text-slate-400">
            Try clearing your search filter or switching back to all categories.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('all');
              setOnlyEnabled(false);
            }}
            className="h-10 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.12] text-sm font-medium text-white cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filtered.map((mod) => (
            <ModuleCard
              key={mod.id}
              module={mod}
              targetBedrockVersion={targetBedrockVersion}
              onToggle={onToggle}
              onConfigure={onConfigure}
            />
          ))}
        </div>
      )}
    </div>
  );
}
