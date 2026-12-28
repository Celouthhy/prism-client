import { RotateCcw, ShieldCheck } from 'lucide-react';
import { BEDROCK_VERSIONS } from '../../data/defaults';
import type { AccentTheme, AppSettings } from '../../types/prism';
import type { DeviceDiagnostics } from '../../utils/deviceInfo';
import { formatBytes } from '../../utils/prismLogic';
import { ToggleSwitch } from '../ToggleSwitch';

interface SettingsViewProps {
  settings: AppSettings;
  diagnostics: DeviceDiagnostics;
  storageBytes: number;
  profileCount: number;
  packCount: number;
  onUpdateSettings: (next: AppSettings) => void;
  onResetWorkspace: () => void;
}

const ACCENTS: { id: AccentTheme; label: string; color: string }[] = [
  { id: 'cyan', label: 'Prism Cyan', color: '#00D4FF' },
  { id: 'violet', label: 'Aurora Violet', color: '#A78BFA' },
  { id: 'electric', label: 'Electric Blue', color: '#3B82F6' },
  { id: 'emerald', label: 'Crystal Emerald', color: '#10B981' },
];

export function SettingsView({
  settings,
  diagnostics,
  storageBytes,
  profileCount,
  packCount,
  onUpdateSettings,
  onResetWorkspace,
}: SettingsViewProps) {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Settings
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Personalize PRISM CLIENT appearance, compatibility target, and safe-launch behavior.
        </p>
      </div>

      {/* Appearance */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-5 space-y-5">
        <h2 className="font-display text-lg font-semibold text-white">Appearance</h2>

        <div className="space-y-2.5">
          <div className="text-xs font-medium text-slate-300">Accent Color</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {ACCENTS.map((accent) => {
              const active = settings.accentTheme === accent.id;
              return (
                <button
                  key={accent.id}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, accentTheme: accent.id })}
                  className={`flex items-center gap-2.5 px-3.5 h-12 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                    active
                      ? 'bg-white/[0.09] border-[var(--prism-accent-border)] text-white'
                      : 'bg-white/[0.025] border-white/[0.08] text-slate-300 hover:text-white'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0"
                    style={{ backgroundColor: accent.color }}
                  />
                  <span className="truncate">{accent.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-white/[0.07]">
          <div>
            <div className="text-sm font-medium text-white">Reduce Motion</div>
            <div className="text-xs text-slate-400">Minimizes UI transitions and zoom animations.</div>
          </div>
          <ToggleSwitch
            checked={settings.reducedMotion}
            onChange={(next) => onUpdateSettings({ ...settings, reducedMotion: next })}
            label="Reduce motion"
          />
        </div>
      </section>

      {/* Bedrock Compatibility */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-5 space-y-4">
        <h2 className="font-display text-lg font-semibold text-white">Minecraft Compatibility</h2>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-white">Target Bedrock Version</div>
            <div className="text-xs text-slate-400">
              Used to flag module compatibility and set manifest min_engine_version on exports.
            </div>
          </div>
          <select
            aria-label="Target Bedrock Version"
            value={settings.targetBedrockVersion}
            onChange={(e) => onUpdateSettings({ ...settings, targetBedrockVersion: e.target.value })}
            className="h-11 rounded-xl bg-[#090C13] border border-white/[0.12] px-3.5 text-sm font-mono text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--prism-accent)] shrink-0"
          >
            {BEDROCK_VERSIONS.map((v) => (
              <option key={v} value={v}>
                Bedrock {v}
              </option>
            ))}
          </select>
        </div>

        <div className="divide-y divide-white/[0.07] pt-2 border-t border-white/[0.07]">
          <div className="py-3.5 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-white">Confirm Before Pack Export</div>
              <div className="text-xs text-slate-400">Shows the test-world safety reminder before downloading .mcpack files.</div>
            </div>
            <ToggleSwitch
              checked={settings.confirmBeforePackExport}
              onChange={(next) => onUpdateSettings({ ...settings, confirmBeforePackExport: next })}
              label="Confirm before pack export"
            />
          </div>

          <div className="py-3.5 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-white">Snap HUD Elements to Grid</div>
              <div className="text-xs text-slate-400">Aligns dragged widgets cleanly inside HUD Editor.</div>
            </div>
            <ToggleSwitch
              checked={settings.snapHudToGrid}
              onChange={(next) => onUpdateSettings({ ...settings, snapHudToGrid: next })}
              label="Snap HUD to grid"
            />
          </div>

          <div className="py-3.5 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-white">Toast Notifications</div>
              <div className="text-xs text-slate-400">Displays brief confirmations when saving, exporting, or importing.</div>
            </div>
            <ToggleSwitch
              checked={settings.notificationsEnabled}
              onChange={(next) => onUpdateSettings({ ...settings, notificationsEnabled: next })}
              label="Enable toast notifications"
            />
          </div>
        </div>
      </section>

      {/* Diagnostics & About */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-5 space-y-4">
        <div className="flex items-center gap-2 text-white">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <h2 className="font-display text-lg font-semibold">About & Architecture</h2>
        </div>

        <p className="text-xs leading-relaxed text-slate-300">
          PRISM CLIENT is designed as a safe, independent Minecraft Bedrock companion workspace.
          On this web companion, all module configurations, profiles, live visual previews, HUD
          layouts, and real <span className="font-mono">.mcpack / .mcaddon</span> archives run
          locally in browser storage. Original Minecraft installations and worlds are never altered.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs rounded-xl bg-white/[0.03] border border-white/[0.07] p-4">
          <div>
            <div className="text-slate-400">Environment</div>
            <div className="text-white font-medium mt-0.5">{diagnostics.platformLabel}</div>
          </div>
          <div>
            <div className="text-slate-400">Profiles</div>
            <div className="text-white font-mono tabular-nums mt-0.5">{profileCount}</div>
          </div>
          <div>
            <div className="text-slate-400">Staged Packs</div>
            <div className="text-white font-mono tabular-nums mt-0.5">{packCount}</div>
          </div>
          <div>
            <div className="text-slate-400">Local Storage</div>
            <div className="text-white font-mono tabular-nums mt-0.5">{formatBytes(storageBytes)}</div>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onResetWorkspace}
            className="h-10 px-4 rounded-xl bg-white/[0.05] hover:bg-rose-500/15 border border-white/[0.1] hover:border-rose-500/35 text-xs font-medium text-slate-200 hover:text-rose-200 flex items-center gap-2 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset all settings & profiles</span>
          </button>
        </div>
      </section>
    </div>
  );
}
