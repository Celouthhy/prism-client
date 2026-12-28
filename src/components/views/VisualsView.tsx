import { useEffect, useState } from 'react';
import {
  Download,
  RotateCcw,
  Scan,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { ASSETS, VISUAL_PRESETS } from '../../data/defaults';
import type {
  CrosshairConfig,
  CrosshairStyle,
  EntityHighlightConfig,
  VisualConfig,
  VisualPresetId,
  ZoomConfig,
} from '../../types/prism';
import {
  applyVisualPreset,
  computeZoomFov,
  getVisualFilterCss,
} from '../../utils/prismLogic';
import {
  computeProportionalSensitivity,
  MAX_ZOOM_LEVEL,
  MIN_ZOOM_LEVEL,
} from '../../utils/zoomMath';
import { CrosshairPreview } from '../CrosshairPreview';
import { ToggleSwitch } from '../ToggleSwitch';

interface VisualsViewProps {
  visuals: VisualConfig;
  zoom: ZoomConfig;
  entityHighlight: EntityHighlightConfig;
  crosshair: CrosshairConfig;
  onUpdateVisuals: (next: VisualConfig) => void;
  onUpdateZoom: (next: ZoomConfig) => void;
  onUpdateHighlight: (next: EntityHighlightConfig) => void;
  onUpdateCrosshair: (next: CrosshairConfig) => void;
  onExportVisualPack: () => void;
  onExportCrosshairPack: () => void;
  onExportHighlightPack: () => void;
}

export function VisualsView({
  visuals,
  zoom,
  entityHighlight,
  crosshair,
  onUpdateVisuals,
  onUpdateZoom,
  onUpdateHighlight,
  onUpdateCrosshair,
  onExportVisualPack,
  onExportCrosshairPack,
  onExportHighlightPack,
}: VisualsViewProps) {
  const [subTab, setSubTab] = useState<'grading' | 'zoom' | 'highlight' | 'crosshair'>('grading');
  const [zoomActive, setZoomActive] = useState(false);

  // Hold 'C' keyboard shortcut to test optical Zoom live
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key.toLowerCase() === 'c' && !e.repeat) {
        if (zoom.holdMode === 'toggle') setZoomActive((v) => !v);
        else setZoomActive(true);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'c' && zoom.holdMode === 'hold') {
        setZoomActive(false);
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [zoom.holdMode]);

  const filterCss = getVisualFilterCss(visuals);
  const scale = zoomActive && zoom.enabled ? Math.min(12, Math.max(1.2, zoom.zoomLevel)) : 1;
  const targetFov = computeZoomFov(75, zoom.zoomLevel);
  const activeFov = zoomActive && zoom.enabled ? targetFov : 75;
  const effectiveSensPct = Math.round(
    computeProportionalSensitivity(1.0, 75, zoom.zoomLevel, zoom.sensitivityScale) * 1000
  ) / 10;

  const setPreset = (id: VisualPresetId) => {
    onUpdateVisuals(applyVisualPreset(visuals, id));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Visuals Studio
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Preview color grading, optical zoom, entity outlines, and custom crosshairs before exporting a real .mcpack.
          </p>
        </div>

        <button
          type="button"
          onClick={
            subTab === 'crosshair'
              ? onExportCrosshairPack
              : subTab === 'highlight'
                ? onExportHighlightPack
                : onExportVisualPack
          }
          className="h-11 px-5 rounded-xl prism-gradient-btn font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>
            {subTab === 'crosshair'
              ? 'Export Crosshair .mcpack'
              : subTab === 'highlight'
                ? 'Export Highlight .mcpack'
                : 'Export Visual .mcpack'}
          </span>
        </button>
      </div>

      {/* Live Preview Viewport */}
      <div className="relative rounded-2xl overflow-hidden border border-white/[0.12] aspect-[16/9] max-h-[420px] w-full bg-[#06090F] select-none">
        <img
          src={ASSETS.visualPreview}
          alt="Live Minecraft Bedrock visual preview valley"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
          style={{
            filter: filterCss,
            transform: `scale(${scale})`,
            transformOrigin: '50% 50%',
            transition: `transform ${zoom.transitionMs}ms cubic-bezier(0.16, 1, 0.3, 1), filter 160ms ease`,
          }}
        />

        {/* Subtle atmospheric bloom tint */}
        {visuals.bloomGlow > 0 && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 38% 18%, rgba(255,255,255,0.45) 0%, rgba(0,212,255,0.08) 38%, transparent 72%)',
              opacity: visuals.bloomGlow / 140,
            }}
          />
        )}

        {/* Fog overlay when fogReduction is OFF */}
        {!visuals.fogReduction && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, rgba(190,218,245,0.28) 0%, rgba(190,218,245,0.12) 45%, transparent 80%)',
            }}
          />
        )}

        {/* Private-world Entity Highlight preview boxes */}
        {entityHighlight.enabled && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ opacity: entityHighlight.intensity / 100 }}
          >
            {entityHighlight.showHostile && (
              <div
                className="absolute left-[26%] top-[56%] w-12 h-20 rounded-md border-2"
                style={{
                  borderColor: entityHighlight.hostileColor,
                  boxShadow: `0 0 12px ${entityHighlight.hostileColor}66`,
                }}
              >
                <span
                  className="text-[10px] font-mono px-1 bg-black/70 text-white absolute -top-4 left-0 whitespace-nowrap"
                >
                  Hostile
                </span>
              </div>
            )}
            {entityHighlight.showPassive && (
              <div
                className="absolute left-[64%] top-[61%] w-14 h-12 rounded-md border-2"
                style={{
                  borderColor: entityHighlight.passiveColor,
                  boxShadow: `0 0 12px ${entityHighlight.passiveColor}66`,
                }}
              >
                <span className="text-[10px] font-mono px-1 bg-black/70 text-white absolute -top-4 left-0 whitespace-nowrap">
                  Passive
                </span>
              </div>
            )}
            {entityHighlight.showItems && (
              <div
                className="absolute left-[46%] top-[73%] w-8 h-8 rounded border-2"
                style={{
                  borderColor: entityHighlight.itemColor,
                  boxShadow: `0 0 10px ${entityHighlight.itemColor}66`,
                }}
              />
            )}
          </div>
        )}

        {/* Live Crosshair */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <CrosshairPreview config={crosshair} />
        </div>

        {/* Viewport readout (real values driven by controls) */}
        <div className="absolute top-3 left-3 px-2.5 py-1.5 rounded-lg bg-black/60 backdrop-blur-md text-[11px] font-mono tabular-nums text-white border border-white/[0.12]">
          {visuals.preset.replace('_', ' ').toUpperCase()} · FOV {activeFov}°
        </div>

        {/* Interactive Mobile Zoom Trigger */}
        {zoom.enabled && zoom.showMobileButton && (
          <button
            type="button"
            aria-label="Test zoom button"
            onPointerDown={() => {
              if (zoom.holdMode === 'toggle') setZoomActive((v) => !v);
              else setZoomActive(true);
            }}
            onPointerUp={() => {
              if (zoom.holdMode === 'hold') setZoomActive(false);
            }}
            onPointerLeave={() => {
              if (zoom.holdMode === 'hold') setZoomActive(false);
            }}
            className={`absolute ${
              zoom.buttonCorner === 'bottom-left'
                ? 'bottom-3 left-3'
                : zoom.buttonCorner === 'top-right'
                  ? 'top-3 right-3'
                  : 'bottom-3 right-3'
            } h-12 px-4 rounded-xl border text-xs font-semibold flex items-center gap-2 backdrop-blur-md cursor-pointer transition-colors ${
              zoomActive
                ? 'bg-[var(--prism-accent)] text-[#05080f] border-transparent'
                : 'bg-black/65 text-white border-white/[0.2] hover:bg-black/80'
            }`}
          >
            <Search className="w-4 h-4" />
            <span className="font-mono tabular-nums">{zoom.zoomLevel.toFixed(1)}x</span>
          </button>
        )}
      </div>

      {/* Section tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0F131C] border border-white/[0.08] overflow-x-auto w-fit max-w-full">
        {[
          { id: 'grading', label: 'Color & Presets' },
          { id: 'zoom', label: 'Zoom' },
          { id: 'highlight', label: 'Entity Highlight' },
          { id: 'crosshair', label: 'Crosshair' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id as typeof subTab)}
            className={`px-4 h-9 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              subTab === tab.id ? 'bg-white/[0.1] text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Sub-panel: Color & Presets */}
      {subTab === 'grading' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-white">Visual Presets</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {VISUAL_PRESETS.map((preset) => {
                const active = visuals.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setPreset(preset.id)}
                    className={`text-left p-4 rounded-2xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-white/[0.07] border-[var(--prism-accent-border)]'
                        : 'bg-[#0F131C]/80 border-white/[0.08] hover:border-white/[0.16]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white">{preset.name}</span>
                      <div className="flex items-center gap-1">
                        {preset.swatches.map((hex) => (
                          <span
                            key={hex}
                            className="w-3 h-3 rounded-full border border-white/20"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                    <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{preset.tagline}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">Fine Tuning</h2>
              <button
                type="button"
                onClick={() => setPreset('prism_vibrant')}
                className="text-xs text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>

            {[
              { key: 'saturation', label: 'Saturation', min: 50, max: 180, unit: '%' },
              { key: 'contrast', label: 'Contrast', min: 70, max: 150, unit: '%' },
              { key: 'brightness', label: 'Brightness', min: 70, max: 140, unit: '%' },
              { key: 'temperature', label: 'Color Temperature', min: -30, max: 30, unit: '' },
              { key: 'bloomGlow', label: 'Atmospheric Glow', min: 0, max: 100, unit: '%' },
            ].map((s) => {
              const val = visuals[s.key as keyof VisualConfig] as number;
              return (
                <div key={s.key} className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor={`vis-${s.key}`} className="text-slate-200 font-medium">
                      {s.label}
                    </label>
                    <span className="font-mono tabular-nums text-[var(--prism-accent)]">
                      {val}
                      {s.unit}
                    </span>
                  </div>
                  <input
                    id={`vis-${s.key}`}
                    type="range"
                    className="prism-slider"
                    min={s.min}
                    max={s.max}
                    value={val}
                    onChange={(e) =>
                      onUpdateVisuals({
                        ...visuals,
                        preset: 'custom',
                        [s.key]: Number(e.target.value),
                      })
                    }
                  />
                </div>
              );
            })}

            <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between">
              <div>
                <div className="text-sm font-medium text-white">Clear Distant Fog</div>
                <div className="text-xs text-slate-400">
                  Pushes Bedrock atmospheric fog back in generated fog JSON.
                </div>
              </div>
              <ToggleSwitch
                checked={visuals.fogReduction}
                onChange={(next) => onUpdateVisuals({ ...visuals, fogReduction: next })}
                label="Clear Distant Fog"
              />
            </div>
          </div>
        </div>
      )}

      {/* Sub-panel: Zoom */}
      {subTab === 'zoom' && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">WI Zoom Camera (2× – 50×)</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Hold <kbd className="px-1.5 py-0.5 rounded bg-white/10 font-mono text-[10px]">C</kbd> or press the preview trigger above.
                </p>
              </div>
              <ToggleSwitch
                checked={zoom.enabled}
                onChange={(next) => onUpdateZoom({ ...zoom, enabled: next })}
                label="Enable Zoom"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5 rounded-xl bg-white/[0.03] border border-white/[0.07] p-3 text-xs">
              <div>
                <div className="text-slate-400">Target FOV</div>
                <div className="font-mono tabular-nums text-white font-semibold mt-0.5">
                  75° → {targetFov}°
                </div>
              </div>
              <div>
                <div className="text-slate-400">Zoom Sens</div>
                <div className="font-mono tabular-nums text-[var(--prism-accent)] font-semibold mt-0.5">
                  {effectiveSensPct}%
                </div>
              </div>
              <div>
                <div className="text-slate-400">FOV Hook</div>
                <div className="font-mono text-amber-300 font-semibold mt-0.5">
                  Offline
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex justify-between text-xs">
                <label htmlFor="zoom-level" className="text-slate-200 font-medium">Magnification</label>
                <span className="font-mono tabular-nums text-[var(--prism-accent)]">{zoom.zoomLevel.toFixed(1)}×</span>
              </div>
              <input
                id="zoom-level"
                type="range"
                className="prism-slider"
                min={MIN_ZOOM_LEVEL}
                max={MAX_ZOOM_LEVEL}
                step={0.5}
                value={zoom.zoomLevel}
                onChange={(e) => onUpdateZoom({ ...zoom, zoomLevel: Number(e.target.value) })}
              />
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {[2, 4, 10, 25, 50].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onUpdateZoom({ ...zoom, zoomLevel: preset })}
                    className={`px-3 h-8 rounded-lg border text-xs font-mono tabular-nums cursor-pointer transition-colors ${
                      Math.abs(zoom.zoomLevel - preset) < 0.25
                        ? 'bg-[var(--prism-accent-soft)] border-[var(--prism-accent-border)] text-white'
                        : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-white'
                    }`}
                  >
                    {preset}×
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <label htmlFor="zoom-ms" className="text-slate-200 font-medium">Smooth Transition</label>
                <span className="font-mono tabular-nums text-[var(--prism-accent)]">{zoom.transitionMs} ms</span>
              </div>
              <input
                id="zoom-ms"
                type="range"
                className="prism-slider"
                min={80}
                max={450}
                step={10}
                value={zoom.transitionMs}
                onChange={(e) => onUpdateZoom({ ...zoom, transitionMs: Number(e.target.value) })}
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <label htmlFor="zoom-sens" className="text-slate-200 font-medium">Zoom Sensitivity Scale</label>
                <span className="font-mono tabular-nums text-[var(--prism-accent)]">{zoom.sensitivityScale.toFixed(2)}×</span>
              </div>
              <input
                id="zoom-sens"
                type="range"
                className="prism-slider"
                min={0.1}
                max={1.5}
                step={0.05}
                value={zoom.sensitivityScale}
                onChange={(e) => onUpdateZoom({ ...zoom, sensitivityScale: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-white">Floating Android Zoom Trigger</span>
              <ToggleSwitch
                checked={zoom.showMobileButton}
                onChange={(next) => onUpdateZoom({ ...zoom, showMobileButton: next })}
                label="Show Mobile Zoom Button"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">Activation Behavior</div>
              <div className="grid grid-cols-2 gap-2">
                {(['hold', 'toggle'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onUpdateZoom({ ...zoom, holdMode: mode })}
                    className={`h-10 rounded-xl border text-xs font-medium capitalize cursor-pointer ${
                      zoom.holdMode === mode
                        ? 'bg-white/[0.1] border-[var(--prism-accent-border)] text-white'
                        : 'bg-white/[0.02] border-white/[0.08] text-slate-400'
                    }`}
                  >
                    {mode} to zoom
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">Button Corner</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'bottom-left', label: 'Bottom Left' },
                  { id: 'bottom-right', label: 'Bottom Right' },
                  { id: 'top-right', label: 'Top Right' },
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onUpdateZoom({ ...zoom, buttonCorner: c.id as ZoomConfig['buttonCorner'] })}
                    className={`h-10 rounded-xl border text-xs font-medium cursor-pointer ${
                      zoom.buttonCorner === c.id
                        ? 'bg-white/[0.1] border-[var(--prism-accent-border)] text-white'
                        : 'bg-white/[0.02] border-white/[0.08] text-slate-400'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-amber-500/8 border border-amber-400/20 p-3.5 text-xs text-amber-100/90 leading-relaxed space-y-1">
              <div className="font-semibold text-amber-200">Camera FOV Integration Status</div>
              <p>
                PRISM separates the overlay Zoom button (<span className="font-mono">prism_zoom_ipc</span>) from camera rendering and never fakes zoom with screen magnification. True in-game FOV narrowing on servers without a Behavior Pack requires a native ARM64 camera adapter (<span className="font-mono">libprism_loader.so</span>), which is not bundled in this build.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Sub-panel: Entity Highlight */}
      {subTab === 'highlight' && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-5 space-y-5">
          <div className="rounded-xl bg-sky-500/8 border border-sky-400/20 p-4 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-sky-300 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed text-sky-100/90 space-y-1">
              <div className="font-semibold text-sky-200">Fair-play & Bedrock policy</div>
              <p>
                Entity Highlight exports documented render-controller outline configs strictly for
                private or server-authorized worlds. PRISM never reads memory, intercepts packets,
                or detects hidden players on public servers.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Scan className="w-4 h-4 text-[var(--prism-accent)]" />
                  <span className="text-sm font-semibold text-white">Enable Outline Preview</span>
                </div>
                <ToggleSwitch
                  checked={entityHighlight.enabled}
                  onChange={(next) => onUpdateHighlight({ ...entityHighlight, enabled: next })}
                  label="Enable Entity Highlight"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <label htmlFor="hl-intensity" className="text-slate-200 font-medium">Outline Intensity</label>
                  <span className="font-mono tabular-nums text-[var(--prism-accent)]">
                    {entityHighlight.intensity}%
                  </span>
                </div>
                <input
                  id="hl-intensity"
                  type="range"
                  className="prism-slider"
                  min={10}
                  max={100}
                  value={entityHighlight.intensity}
                  onChange={(e) => onUpdateHighlight({ ...entityHighlight, intensity: Number(e.target.value) })}
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
                <div>
                  <div className="text-sm font-medium text-white">Allow on Authorized Servers</div>
                  <div className="text-xs text-slate-400">Defaults off for multiplayer safety.</div>
                </div>
                <ToggleSwitch
                  checked={entityHighlight.allowInMultiplayer}
                  onChange={(next) => onUpdateHighlight({ ...entityHighlight, allowInMultiplayer: next })}
                  label="Allow on authorized servers"
                />
              </div>
            </div>

            <div className="space-y-3">
              {[
                { key: 'showHostile', colorKey: 'hostileColor', label: 'Hostile Mobs' },
                { key: 'showPassive', colorKey: 'passiveColor', label: 'Passive Mobs' },
                { key: 'showItems', colorKey: 'itemColor', label: 'Dropped Items' },
              ].map((cat) => (
                <div
                  key={cat.key}
                  className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] border border-white/[0.07] px-4 py-2.5"
                >
                  <span className="text-sm text-slate-200 font-medium">{cat.label}</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label={`${cat.label} highlight color`}
                      value={entityHighlight[cat.colorKey as 'hostileColor' | 'passiveColor' | 'itemColor']}
                      onChange={(e) =>
                        onUpdateHighlight({
                          ...entityHighlight,
                          [cat.colorKey]: e.target.value,
                        })
                      }
                      className="w-9 h-8 rounded-lg border border-white/[0.14] bg-transparent cursor-pointer"
                    />
                    <ToggleSwitch
                      checked={Boolean(entityHighlight[cat.key as 'showHostile' | 'showPassive' | 'showItems'])}
                      onChange={(next) => onUpdateHighlight({ ...entityHighlight, [cat.key]: next })}
                      label={`Highlight ${cat.label}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Sub-panel: Crosshair */}
      {subTab === 'crosshair' && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-white">Reticle Style</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {([
                { id: 'classic', label: 'Classic' },
                { id: 'dot', label: 'Dot' },
                { id: 'ring', label: 'Ring' },
                { id: 'brackets', label: 'Brackets' },
                { id: 'prism', label: 'PRISM' },
              ] as { id: CrosshairStyle; label: string }[]).map((style) => (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => onUpdateCrosshair({ ...crosshair, style: style.id })}
                  className={`h-11 rounded-xl border text-xs font-medium cursor-pointer ${
                    crosshair.style === style.id
                      ? 'bg-white/[0.1] border-[var(--prism-accent-border)] text-white'
                      : 'bg-white/[0.02] border-white/[0.08] text-slate-400 hover:text-white'
                  }`}
                >
                  {style.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-sm font-medium text-white">Crosshair Color</span>
              <div className="flex items-center gap-2">
                {['#00d4ff', '#ffffff', '#a78bfa', '#10b981', '#ff4d6d'].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Set crosshair color ${hex}`}
                    onClick={() => onUpdateCrosshair({ ...crosshair, color: hex })}
                    className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                      crosshair.color.toLowerCase() === hex ? 'border-white' : 'border-white/15'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom crosshair color"
                  value={crosshair.color}
                  onChange={(e) => onUpdateCrosshair({ ...crosshair, color: e.target.value })}
                  className="w-8 h-8 rounded-lg border border-white/15 bg-transparent cursor-pointer"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
              <span className="text-sm font-medium text-white">Center Dot</span>
              <ToggleSwitch
                checked={crosshair.centerDot}
                onChange={(next) => onUpdateCrosshair({ ...crosshair, centerDot: next })}
                label="Show center dot"
              />
            </div>
          </div>

          <div className="space-y-4">
            {[
              { key: 'size', label: 'Size', min: 8, max: 32, unit: 'px' },
              { key: 'thickness', label: 'Thickness', min: 1, max: 4, unit: 'px' },
              { key: 'gap', label: 'Center Gap', min: 0, max: 12, unit: 'px' },
              { key: 'opacity', label: 'Opacity', min: 20, max: 100, unit: '%' },
            ].map((s) => (
              <div key={s.key} className="space-y-2">
                <div className="flex justify-between text-xs">
                  <label htmlFor={`ch-${s.key}`} className="text-slate-200 font-medium">{s.label}</label>
                  <span className="font-mono tabular-nums text-[var(--prism-accent)]">
                    {crosshair[s.key as keyof CrosshairConfig]}
                    {s.unit}
                  </span>
                </div>
                <input
                  id={`ch-${s.key}`}
                  type="range"
                  className="prism-slider"
                  min={s.min}
                  max={s.max}
                  value={Number(crosshair[s.key as keyof CrosshairConfig])}
                  onChange={(e) => onUpdateCrosshair({ ...crosshair, [s.key]: Number(e.target.value) })}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
