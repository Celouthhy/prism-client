import { useEffect, useRef, useState } from 'react';
import { Grid3x3, RotateCcw, Search, Shield } from 'lucide-react';
import { ASSETS, createDefaultHudElements } from '../../data/defaults';
import type { CrosshairConfig, HudElementId, HudElementState } from '../../types/prism';
import { clampHudCoords } from '../../utils/prismLogic';
import { CrosshairPreview } from '../CrosshairPreview';
import { ToggleSwitch } from '../ToggleSwitch';

interface HudEditorViewProps {
  elements: HudElementState[];
  crosshair: CrosshairConfig;
  snapToGrid: boolean;
  onToggleSnap: (snap: boolean) => void;
  onUpdateElements: (next: HudElementState[]) => void;
  onNotify: (msg: string) => void;
}

export function HudEditorView({
  elements,
  crosshair,
  snapToGrid,
  onToggleSnap,
  onUpdateElements,
  onNotify,
}: HudEditorViewProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [selectedId, setSelectedId] = useState<HudElementId>('fps');
  const [draggingId, setDraggingId] = useState<HudElementId | null>(null);
  const [pressedKeys, setPressedKeys] = useState<Record<string, boolean>>({});
  const [cpsCount, setCpsCount] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const clickTimestamps = useRef<number[]>([]);

  // Backward-compatible hydration so saved profiles created before 'timer' still show it
  const resolvedElements: HudElementState[] = elements.some((e) => e.id === 'timer')
    ? elements
    : [
        ...elements,
        { id: 'timer', label: 'Session Timer', visible: true, x: 3, y: 26, scale: 0.95, opacity: 90, showBackground: true },
      ];

  const selected = resolvedElements.find((e) => e.id === selectedId) || resolvedElements[0];

  // Track real WASD presses for Keystrokes preview
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd'].includes(k)) {
        setPressedKeys((prev) => ({ ...prev, [k]: true }));
      }
    };
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd'].includes(k)) {
        setPressedKeys((prev) => ({ ...prev, [k]: false }));
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // Decay CPS clicks every 250ms & tick live session timer every second
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      clickTimestamps.current = clickTimestamps.current.filter((t) => now - t <= 1000);
      setCpsCount(clickTimestamps.current.length);
    }, 250);
    const sessionTick = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(sessionTick);
    };
  }, []);

  const updateOne = (id: HudElementId, patch: Partial<HudElementState>) => {
    onUpdateElements(resolvedElements.map((el) => (el.id === id ? { ...el, ...patch } : el)));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingId || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const rawX = ((e.clientX - rect.left) / rect.width) * 100 - 4;
    const rawY = ((e.clientY - rect.top) / rect.height) * 100 - 4;
    const { x, y } = clampHudCoords(rawX, rawY, snapToGrid);
    updateOne(draggingId, { x, y });
  };

  const handlePointerUp = () => {
    setDraggingId(null);
  };

  const registerTap = () => {
    clickTimestamps.current.push(Date.now());
    setCpsCount(clickTimestamps.current.length);
  };

  const handleReset = () => {
    onUpdateElements(createDefaultHudElements());
    onNotify('HUD layout reset to default positions.');
  };

  const renderElementContent = (el: HudElementState) => {
    const plateClass = el.showBackground
      ? 'bg-black/60 backdrop-blur-md border border-white/[0.18]'
      : 'bg-transparent';

    switch (el.id) {
      case 'fps':
        return (
          <div className={`px-2.5 py-1 rounded-lg font-mono text-xs tabular-nums text-white ${plateClass}`}>
            FPS: 120
          </div>
        );
      case 'cps':
        return (
          <div className={`px-2.5 py-1 rounded-lg font-mono text-xs tabular-nums text-white ${plateClass}`}>
            CPS: {cpsCount}
          </div>
        );
      case 'timer': {
        const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
        const secs = String(elapsedSec % 60).padStart(2, '0');
        return (
          <div className={`px-2.5 py-1 rounded-lg font-mono text-xs tabular-nums text-white whitespace-nowrap ${plateClass}`}>
            {mins}:{secs}
          </div>
        );
      }
      case 'coords':
        return (
          <div className={`px-2.5 py-1 rounded-lg font-mono text-[11px] tabular-nums text-white whitespace-nowrap ${plateClass}`}>
            XYZ: 142 · 68 · -291
          </div>
        );
      case 'compass':
        return (
          <div className={`px-3 py-1 rounded-lg font-mono text-[11px] tabular-nums text-white whitespace-nowrap ${plateClass}`}>
            NW · <span className="text-[var(--prism-accent)] font-semibold">N 0°</span> · NE
          </div>
        );
      case 'armor':
        return (
          <div className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 text-[10px] font-mono tabular-nums text-white ${plateClass}`}>
            <Shield className="w-3.5 h-3.5 text-cyan-300" />
            <span>94%</span>
          </div>
        );
      case 'keystrokes':
        return (
          <div className="grid grid-cols-3 gap-1 w-[84px] text-[10px] font-mono font-semibold select-none">
            <div />
            <div
              className={`h-6 rounded flex items-center justify-center border ${
                pressedKeys.w
                  ? 'bg-[var(--prism-accent)] text-[#05080f] border-transparent'
                  : 'bg-black/60 text-white border-white/20'
              }`}
            >
              W
            </div>
            <div />
            {(['a', 's', 'd'] as const).map((key) => (
              <div
                key={key}
                className={`h-6 rounded flex items-center justify-center border uppercase ${
                  pressedKeys[key]
                    ? 'bg-[var(--prism-accent)] text-[#05080f] border-transparent'
                    : 'bg-black/60 text-white border-white/20'
                }`}
              >
                {key}
              </div>
            ))}
          </div>
        );
      case 'zoomBtn':
        return (
          <div className="w-10 h-10 rounded-xl bg-black/65 border border-white/25 backdrop-blur-md flex items-center justify-center text-[var(--prism-accent)]">
            <Search className="w-4 h-4" />
          </div>
        );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            HUD Editor
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Drag overlays into thumb-friendly positions. Press WASD or click the viewport to test Keystrokes & CPS.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleSnap(!snapToGrid)}
            className={`h-10 px-3.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              snapToGrid
                ? 'bg-[var(--prism-accent-soft)] border-[var(--prism-accent-border)] text-white'
                : 'bg-[#0F131C] border-white/[0.1] text-slate-300'
            }`}
          >
            <Grid3x3 className="w-3.5 h-3.5" />
            <span>Snap grid</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="h-10 px-3.5 rounded-xl bg-[#0F131C] border border-white/[0.1] text-xs font-medium text-slate-200 hover:text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset layout</span>
          </button>
        </div>
      </div>

      {/* Interactive Drag-and-Drop Game Stage */}
      <div
        ref={stageRef}
        data-testid="hud-editor-stage"
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onClick={registerTap}
        className="relative w-full aspect-[16/9] max-h-[460px] rounded-2xl overflow-hidden border border-white/[0.14] bg-[#080B12] select-none touch-none"
      >
        <img
          src={ASSETS.hudArena}
          alt="Sky island arena backdrop for positioning HUD elements"
          referrerPolicy="no-referrer"
          draggable={false}
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />

        {snapToGrid && (
          <div
            className="absolute inset-0 pointer-events-none opacity-20"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.28) 1px, transparent 1px)',
              backgroundSize: '10% 10%',
            }}
          />
        )}

        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <CrosshairPreview config={crosshair} />
        </div>

        {resolvedElements
          .filter((el) => el.visible)
          .map((el) => {
            const isSelected = el.id === selectedId;
            return (
              <div
                key={el.id}
                role="button"
                tabIndex={0}
                aria-label={`Move ${el.label} HUD widget`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setSelectedId(el.id);
                  setDraggingId(el.id);
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedId(el.id);
                }}
                style={{
                  left: `${el.x}%`,
                  top: `${el.y}%`,
                  transform: `scale(${el.scale})`,
                  transformOrigin: 'top left',
                  opacity: el.opacity / 100,
                }}
                className={`absolute cursor-grab active:cursor-grabbing rounded-lg transition-shadow ${
                  isSelected ? 'ring-2 ring-[var(--prism-accent)] ring-offset-2 ring-offset-black/40' : ''
                }`}
              >
                {renderElementContent(el)}
              </div>
            );
          })}
      </div>

      {/* Honest layer note */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F131C]/60 px-4 py-3 text-xs text-slate-300 leading-relaxed">
        <strong className="text-white">Layer breakdown:</strong> Overlay refresh (Hz), Widget taps/s, Session Timer, and Crosshair (alpha 0.8) run in the Android overlay (<span className="font-mono text-[var(--prism-accent)]">SYSTEM_ALERT_WINDOW</span>). They do not read Minecraft FPS or in-game clicks. Coordinates, Compass, and Armor require a world/server Behavior Pack (<span className="font-mono">@minecraft/server</span>). Keystrokes shown above are a layout preview.
      </div>

      {/* Element Picker & Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-4 space-y-2">
          <h2 className="font-display text-base font-semibold text-white px-1 pb-1">Elements</h2>
          <div className="divide-y divide-white/[0.06]">
            {resolvedElements.map((el) => {
              const active = el.id === selectedId;
              return (
                <div
                  key={el.id}
                  className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl transition-colors ${
                    active ? 'bg-white/[0.06]' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(el.id)}
                    className="flex-1 text-left py-2 cursor-pointer"
                  >
                    <div className={`text-sm font-medium ${active ? 'text-white' : 'text-slate-300'}`}>
                      {el.label}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      X {el.x}% · Y {el.y}%
                    </div>
                  </button>
                  <ToggleSwitch
                    checked={el.visible}
                    onChange={(next) => updateOne(el.id, { visible: next })}
                    label={`Show ${el.label}`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">{selected.label}</h2>
              <p className="text-xs text-slate-400">Fine-tune placement, scale, and opacity.</p>
            </div>
            <ToggleSwitch
              checked={selected.visible}
              onChange={(next) => updateOne(selected.id, { visible: next })}
              label={`Toggle ${selected.label} visibility`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <label htmlFor="hud-x" className="text-slate-200 font-medium">Horizontal (X)</label>
                <span className="font-mono tabular-nums text-[var(--prism-accent)]">{selected.x}%</span>
              </div>
              <input
                id="hud-x"
                type="range"
                className="prism-slider"
                min={0}
                max={92}
                step={0.5}
                value={selected.x}
                onChange={(e) => updateOne(selected.id, { x: Number(e.target.value) })}
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <label htmlFor="hud-y" className="text-slate-200 font-medium">Vertical (Y)</label>
                <span className="font-mono tabular-nums text-[var(--prism-accent)]">{selected.y}%</span>
              </div>
              <input
                id="hud-y"
                type="range"
                className="prism-slider"
                min={0}
                max={88}
                step={0.5}
                value={selected.y}
                onChange={(e) => updateOne(selected.id, { y: Number(e.target.value) })}
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <label htmlFor="hud-scale" className="text-slate-200 font-medium">Scale</label>
                <span className="font-mono tabular-nums text-[var(--prism-accent)]">{selected.scale.toFixed(2)}x</span>
              </div>
              <input
                id="hud-scale"
                type="range"
                className="prism-slider"
                min={0.6}
                max={1.5}
                step={0.05}
                value={selected.scale}
                onChange={(e) => updateOne(selected.id, { scale: Number(e.target.value) })}
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <label htmlFor="hud-opacity" className="text-slate-200 font-medium">Opacity</label>
                <span className="font-mono tabular-nums text-[var(--prism-accent)]">{selected.opacity}%</span>
              </div>
              <input
                id="hud-opacity"
                type="range"
                className="prism-slider"
                min={25}
                max={100}
                step={5}
                value={selected.opacity}
                onChange={(e) => updateOne(selected.id, { opacity: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-white">Backdrop Plate</div>
              <div className="text-xs text-slate-400">Adds subtle dark glass framing for daylight contrast.</div>
            </div>
            <ToggleSwitch
              checked={selected.showBackground}
              onChange={(next) => updateOne(selected.id, { showBackground: next })}
              label="Show backdrop plate"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
