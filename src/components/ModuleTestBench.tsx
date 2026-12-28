import { useEffect, useRef, useState } from 'react';
import { Flame, MousePointerClick, Search, Shield, X } from 'lucide-react';
import type { ClientProfile } from '../types/prism';
import { ASSETS } from '../data/defaults';
import { CrosshairPreview } from './CrosshairPreview';
import { getVisualFilterCss } from '../utils/prismLogic';

interface ModuleTestBenchProps {
  profile: ClientProfile;
  onClose: () => void;
}

export function ModuleTestBench({ profile, onClose }: ModuleTestBenchProps) {
  const has = (id: string) => profile.modules.some((m) => m.id === id && m.enabled);
  const mod = (id: string) => profile.modules.find((m) => m.id === id);

  const [zoomed, setZoomed] = useState(false);
  const [cps, setCps] = useState(0);
  const [fps, setFps] = useState(60);
  const [heading, setHeading] = useState(0);
  const [pressed, setPressed] = useState<Record<string, boolean>>({});
  const [showFire, setShowFire] = useState(true);
  const clicksRef = useRef<number[]>([]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd'].includes(k)) {
        setPressed((p) => ({ ...p, [k]: true }));
        if (k === 'a') setHeading((h) => (h - 6 + 360) % 360);
        if (k === 'd') setHeading((h) => (h + 6) % 360);
      }
      if (k === 'c' && has('zoom')) setZoomed(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd'].includes(k)) setPressed((p) => ({ ...p, [k]: false }));
      if (k === 'c') setZoomed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [profile.modules]);

  useEffect(() => {
    let rafId = 0;
    let frames = 0;
    let last = performance.now();
    const tick = (now: number) => {
      frames++;
      if (now - last >= 600) {
        setFps(Math.round((frames * 1000) / (now - last)));
        frames = 0;
        last = now;
      }
      const cutoff = Date.now() - 1000;
      clicksRef.current = clicksRef.current.filter((t) => t > cutoff);
      setCps(clicksRef.current.length);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleViewportClick = () => {
    clicksRef.current.push(Date.now());
    setCps(clicksRef.current.filter((t) => Date.now() - t < 1000).length);
  };

  const lowFireOffset = Number(mod('low_fire')?.settings.find((s) => s.key === 'offsetPercent')?.value ?? 45);
  const lowFireTranslucent = Boolean(mod('low_fire')?.settings.find((s) => s.key === 'translucent')?.value ?? true);
  const fullbrightLift = has('fullbright')
    ? Number(mod('fullbright')?.settings.find((s) => s.key === 'lift')?.value ?? 35)
    : 0;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const cardinal = dirs[Math.round(heading / 45) % 8];

  const visualFilter = has('vibrant_mode')
    ? getVisualFilterCss({
        ...profile.visuals,
        brightness: Math.min(140, profile.visuals.brightness + Math.round(fullbrightLift * 0.45)),
      })
    : fullbrightLift > 0
      ? `brightness(${(1 + fullbrightLift / 160).toFixed(2)})`
      : 'none';

  return (
    <section className="rounded-2xl border border-[var(--prism-accent-border)] bg-[#0B0F18] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Live Module Test Bench
          </h2>
          <p className="text-xs text-slate-400">
            Click viewport for CPS · Press WASD for keystrokes · Hold <span className="font-mono text-slate-200">C</span> or Zoom button for {profile.zoom.zoomLevel.toFixed(1)}x FOV zoom.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {has('low_fire') && (
            <button
              type="button"
              onClick={() => setShowFire((v) => !v)}
              className={`h-9 px-3 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                showFire
                  ? 'bg-orange-500/20 border-orange-400/40 text-orange-200'
                  : 'bg-white/[0.05] border-white/[0.1] text-slate-300'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>{showFire ? 'Hide Fire' : 'Test Fire'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close test bench"
            className="w-9 h-9 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        role="button"
        tabIndex={0}
        aria-label="Interactive module test viewport"
        onClick={handleViewportClick}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = (e.clientX - rect.left) / Math.max(1, rect.width);
          setHeading(Math.round(ratio * 360) % 360);
        }}
        className="relative h-64 sm:h-72 rounded-xl overflow-hidden border border-white/[0.12] bg-[#06080E] select-none cursor-crosshair"
      >
        <img
          src={ASSETS.hudArena}
          alt="Interactive Minecraft Bedrock test viewport"
          draggable={false}
          className="w-full h-full object-cover"
          style={{
            filter: visualFilter,
            transform: zoomed ? `scale(${Math.min(12, profile.zoom.zoomLevel)})` : 'scale(1)',
            transformOrigin: '50% 50%',
            transition: `transform ${profile.zoom.transitionMs}ms cubic-bezier(0.16, 1, 0.3, 1)`,
          }}
        />

        {has('entity_highlight') && (
          <div className="pointer-events-none absolute inset-0">
            <div
              style={{
                borderColor: profile.entityHighlight.hostileColor,
                opacity: profile.entityHighlight.intensity / 100,
              }}
              className="absolute left-[28%] top-[44%] w-10 h-16 border-2 rounded-sm flex items-start justify-center"
            >
              <span
                style={{ backgroundColor: profile.entityHighlight.hostileColor }}
                className="text-[9px] font-mono text-black px-1 -mt-4 rounded-xs font-bold"
              >
                MOB
              </span>
            </div>
            <div
              style={{
                borderColor: profile.entityHighlight.passiveColor,
                opacity: profile.entityHighlight.intensity / 100,
              }}
              className="absolute right-[26%] top-[48%] w-11 h-12 border-2 rounded-sm flex items-start justify-center"
            >
              <span
                style={{ backgroundColor: profile.entityHighlight.passiveColor }}
                className="text-[9px] font-mono text-black px-1 -mt-4 rounded-xs font-bold"
              >
                ALLY
              </span>
            </div>
          </div>
        )}

        {has('low_fire') && showFire && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0"
            style={{
              height: `${Math.max(14, Math.round(52 * (1 - lowFireOffset / 100)))}%`,
              opacity: lowFireTranslucent ? 0.55 : 0.85,
              background:
                'linear-gradient(to top, rgba(255,140,0,0.85) 0%, rgba(255,80,0,0.45) 55%, rgba(255,60,0,0) 100%)',
            }}
          />
        )}

        {has('crosshair') && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <CrosshairPreview config={profile.crosshair} />
          </div>
        )}

        <div className="pointer-events-none absolute top-3 left-3 flex flex-col gap-1.5 font-mono text-[11px] tabular-nums">
          {has('hud_fps') && (
            <div className="px-2.5 py-1 rounded-lg bg-black/65 border border-white/[0.14] text-white">
              FPS <span className="text-[var(--prism-accent)]">{fps}</span>
            </div>
          )}
          {has('hud_cps') && (
            <div className="px-2.5 py-1 rounded-lg bg-black/65 border border-white/[0.14] text-white flex items-center gap-1.5">
              <MousePointerClick className="w-3 h-3 text-[var(--prism-accent)]" />
              <span>CPS {cps}</span>
            </div>
          )}
        </div>

        {has('hud_compass') && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-lg bg-black/65 border border-white/[0.14] font-mono text-[11px] text-white tabular-nums">
            <span className="text-[var(--prism-accent)]">{cardinal}</span> · {heading}°
          </div>
        )}

        {has('hud_keystrokes') && (
          <div className="pointer-events-none absolute top-3 right-3 grid grid-cols-3 gap-1 w-20 font-mono text-[10px] font-bold">
            <div />
            <div
              className={`h-6 rounded flex items-center justify-center border ${
                pressed.w
                  ? 'bg-[var(--prism-accent)] text-[#060911] border-transparent'
                  : 'bg-black/65 text-white border-white/[0.15]'
              }`}
            >
              W
            </div>
            <div />
            {(['a', 's', 'd'] as const).map((k) => (
              <div
                key={k}
                className={`h-6 rounded flex items-center justify-center border uppercase ${
                  pressed[k]
                    ? 'bg-[var(--prism-accent)] text-[#060911] border-transparent'
                    : 'bg-black/65 text-white border-white/[0.15]'
                }`}
              >
                {k}
              </div>
            ))}
          </div>
        )}

        {has('hud_armor') && (
          <div className="pointer-events-none absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-black/65 border border-white/[0.14] font-mono text-[11px] text-emerald-300 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" />
            <span>ARM 94%</span>
          </div>
        )}

        {has('zoom') && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setZoomed((z) => !z);
            }}
            className={`absolute bottom-3 right-3 h-9 px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border cursor-pointer ${
              zoomed
                ? 'bg-[var(--prism-accent)] text-[#060911] border-transparent'
                : 'bg-black/70 text-white border-white/[0.2] hover:bg-black/85'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>{zoomed ? `Zoom ${profile.zoom.zoomLevel.toFixed(1)}x ON` : 'Test Zoom'}</span>
          </button>
        )}
      </div>
    </section>
  );
}
