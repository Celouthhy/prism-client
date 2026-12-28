import { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type { ClientProfile } from '../types/prism';
import { serializeProfile } from '../utils/prismLogic';
import { triggerDownload } from '../utils/packBuilder';

interface SafeLaunchModalProps {
  open: boolean;
  onClose: () => void;
  profile: ClientProfile;
  preferredMode: 'official' | 'work_profile';
  onChangeMode: (mode: 'official' | 'work_profile') => void;
  onRecordLaunch: () => void;
  onNotify: (msg: string) => void;
  isAndroid: boolean;
}

export function SafeLaunchModal({
  open,
  onClose,
  profile,
  preferredMode,
  onChangeMode,
  onRecordLaunch,
  onNotify,
  isAndroid,
}: SafeLaunchModalProps) {
  const [confirmSafe, setConfirmSafe] = useState(true);
  const [copiedUri, setCopiedUri] = useState(false);

  if (!open) return null;

  const activeCount = profile.modules.filter((m) => m.enabled).length;
  const launchUri = 'minecraft://';

  const handleLaunch = () => {
    if (!confirmSafe) return;
    onRecordLaunch();
    onNotify(
      isAndroid
        ? 'Launching official Minecraft Bedrock via system intent.'
        : 'Attempted minecraft:// launch handoff. On desktop/web, open on Android with Bedrock installed.'
    );
    // Use hidden anchor click instead of window.open (iFrame safe)
    const link = document.createElement('a');
    link.href = launchUri;
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
    onClose();
  };

  const handleCopyUri = async () => {
    try {
      await navigator.clipboard.writeText(launchUri);
      setCopiedUri(true);
      onNotify('Copied minecraft:// launch URI.');
      window.setTimeout(() => setCopiedUri(false), 2000);
    } catch {
      onNotify('Launch URI: minecraft://');
    }
  };

  const handleBackupProfile = () => {
    const blob = new Blob([serializeProfile(profile)], { type: 'application/json' });
    triggerDownload(blob, `prism_profile_${profile.name.toLowerCase().replace(/\s+/g, '_')}.json`);
    onNotify(`Saved backup snapshot for "${profile.name}".`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Safe launch Minecraft Bedrock"
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#0D111A] border border-white/[0.12] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h2 className="font-display text-lg font-semibold text-white">
              Safe Launch Minecraft
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close launch dialog"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/20 p-4 text-xs leading-relaxed text-emerald-100/90 space-y-1.5">
            <div className="font-semibold text-emerald-300">World protection active</div>
            <p>
              PRISM CLIENT keeps all profiles, packs, and settings isolated in its own storage.
              Launching never replaces the official Minecraft APK, edits game memory, or auto-enables
              add-ons on your existing worlds.
            </p>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-300">Instance mode</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onChangeMode('official')}
                className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  preferredMode === 'official'
                    ? 'bg-white/[0.07] border-[var(--prism-accent-border)] text-white'
                    : 'bg-white/[0.02] border-white/[0.08] text-slate-300'
                }`}
              >
                <div className="text-sm font-semibold">Official Minecraft</div>
                <div className="text-xs text-slate-400 mt-1">
                  Launches com.mojang.minecraftpe safely via system URI.
                </div>
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('work_profile')}
                className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  preferredMode === 'work_profile'
                    ? 'bg-white/[0.07] border-[var(--prism-accent-border)] text-white'
                    : 'bg-white/[0.02] border-white/[0.08] text-slate-300'
                }`}
              >
                <div className="text-sm font-semibold">Work / Dual App</div>
                <div className="text-xs text-slate-400 mt-1">
                  Requires an existing Android Work Profile or OEM clone.
                </div>
              </button>
            </div>
            {preferredMode === 'work_profile' && (
              <p className="text-xs text-slate-400 flex items-start gap-2 pt-1">
                <Smartphone className="w-4 h-4 shrink-0 text-amber-300 mt-0.5" />
                <span>
                  Android does not allow third-party apps to silently clone Minecraft. If your device
                  supports Dual Messenger / Work Profile, install a separate copy there and test packs
                  on a duplicate world.
                </span>
              </p>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl bg-white/[0.03] border border-white/[0.08] px-4 py-3 text-xs">
            <div className="text-slate-300">
              Active profile: <span className="font-semibold text-white">{profile.name}</span>
              <span className="mx-2 text-slate-600">·</span>
              <span className="font-mono tabular-nums">{activeCount} modules</span>
            </div>
            <button
              type="button"
              onClick={handleBackupProfile}
              className="text-[var(--prism-accent)] hover:underline font-medium cursor-pointer whitespace-nowrap"
            >
              Export JSON
            </button>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={confirmSafe}
              onChange={(e) => setConfirmSafe(e.target.checked)}
              className="mt-0.5 accent-cyan-400 w-4 h-4"
            />
            <span>
              I understand packs should be tested on a copy of a world before enabling them on
              primary survival saves.
            </span>
          </label>
        </div>

        <div className="px-5 py-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleCopyUri}
            className="h-11 px-4 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            {copiedUri ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copiedUri ? 'Copied URI' : 'Copy URI'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-4 rounded-xl text-sm text-slate-300 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleLaunch}
              disabled={!confirmSafe}
              className="h-11 px-5 rounded-xl prism-gradient-btn font-semibold text-sm flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Open Minecraft</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
