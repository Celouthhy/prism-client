import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileArchive,
  Info,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ASSETS } from '../../data/defaults';
import type { CrosshairConfig, StagedPack } from '../../types/prism';
import { inspectUploadedPack, triggerDownload } from '../../utils/packBuilder';
import { formatBytes } from '../../utils/prismLogic';
import { CrosshairPreview } from '../CrosshairPreview';
import { ToggleSwitch } from '../ToggleSwitch';

interface ResourcePacksViewProps {
  packs: StagedPack[];
  targetBedrockVersion: string;
  confirmBeforeExport: boolean;
  crosshair?: CrosshairConfig;
  lowFireEnabled?: boolean;
  onAddPack: (pack: StagedPack) => void;
  onTogglePack: (id: string, enabled: boolean) => void;
  onDeletePack: (id: string) => void;
  onExportBuiltinPack: (pack: StagedPack) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function ResourcePacksView({
  packs,
  targetBedrockVersion,
  confirmBeforeExport,
  crosshair,
  lowFireEnabled = true,
  onAddPack,
  onTogglePack,
  onDeletePack,
  onExportBuiltinPack,
  onNotify,
}: ResourcePacksViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importing, setImporting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [detailPack, setDetailPack] = useState<StagedPack | null>(null);
  const [pendingExport, setPendingExport] = useState<StagedPack | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImporting(true);
    try {
      for (const file of Array.from(files)) {
        const result = await inspectUploadedPack(file, targetBedrockVersion);
        if (result.error) {
          onNotify(result.error, 'error');
        } else if (result.pack) {
          onAddPack(result.pack);
          onNotify(`Imported "${result.pack.name}" into PRISM workspace.`, 'success');
        }
      }
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const requestExport = (pack: StagedPack) => {
    if (confirmBeforeExport) {
      setPendingExport(pack);
    } else {
      onExportBuiltinPack(pack);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Resource Packs
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Import real .mcpack or .mcaddon archives to inspect their manifest, or export built-in PRISM packs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const raw = window.localStorage.getItem('prism_client_workspace_v1') || '{}';
              const blob = new Blob([raw], { type: 'application/json' });
              const date = new Date().toISOString().slice(0, 10);
              triggerDownload(blob, `prism_packs_backup_${date}.json`);
              onNotify('Exported workspace pack queue backup.', 'success');
            }}
            className="h-11 px-4 rounded-xl bg-[#0F131C] border border-white/[0.1] hover:bg-white/[0.06] text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Backup Queue</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="h-11 px-5 rounded-xl prism-gradient-btn font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            <span>{importing ? 'Inspecting...' : 'Import .mcpack / .mcaddon'}</span>
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".mcpack,.mcaddon,.zip"
          multiple
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>

      {/* Live Generated Texture Preview Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/75 p-4 flex items-center gap-4">
          <div className="w-16 h-16 rounded-xl bg-[#080B12] border border-white/[0.1] flex items-center justify-center shrink-0">
            {crosshair ? (
              <CrosshairPreview config={crosshair} />
            ) : (
              <div className="w-3 h-3 rounded-full border border-[var(--prism-accent)]" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white">Crosshair Texture Preview</div>
            <div className="text-xs text-slate-400 mt-0.5 leading-relaxed">
              Exported as <span className="font-mono text-slate-300">textures/ui/cross_hair.png</span> inside your generated .mcpack using active style ({crosshair?.style ?? 'prism'}).
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/75 p-4 flex items-center gap-4">
          <div className="w-16 h-16 rounded-xl bg-[#080B12] border border-white/[0.1] overflow-hidden relative shrink-0">
            <div
              className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-orange-500/80 via-amber-400/50 to-transparent transition-all"
              style={{ height: lowFireEnabled ? '36%' : '82%' }}
            />
            <div className="absolute inset-x-2 top-2 text-[9px] font-mono text-slate-400 text-center">
              {lowFireEnabled ? 'LOW' : 'VANILLA'}
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white">Fire Overlay Preview</div>
            <div className="text-xs text-slate-400 mt-0.5 leading-relaxed">
              Exported as <span className="font-mono text-slate-300">fire_0.png</span> / <span className="font-mono text-slate-300">fire_1.png</span>. {lowFireEnabled ? 'Low-fire height keeps combat visibility clear.' : 'Standard full-height flame texture.'}
            </div>
          </div>
        </div>
      </div>

      {/* Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`rounded-2xl border border-dashed p-6 sm:p-8 text-center transition-colors ${
          dragOver
            ? 'border-[var(--prism-accent)] bg-[var(--prism-accent-soft)]'
            : 'border-white/[0.14] bg-[#0F131C]/50'
        }`}
      >
        <FileArchive className="w-7 h-7 text-[var(--prism-accent)] mx-auto mb-2.5" />
        <div className="text-sm font-medium text-white">
          Drop .mcpack, .mcaddon, or .zip archives to inspect
        </div>
        <p className="text-xs text-slate-400 mt-1">
          Files are inspected locally in your browser. PRISM never uploads packs or modifies existing Minecraft worlds.
        </p>
      </div>

      {/* Pack list */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {packs.map((pack) => (
          <div
            key={pack.id}
            className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-4 flex flex-col gap-4"
          >
            <div className="flex items-start gap-3">
              <img
                src={pack.manifest?.iconDataUrl || ASSETS.packEmblem}
                alt={pack.name}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-xl object-cover border border-white/[0.1] shrink-0"
              />
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-white truncate">{pack.name}</h3>
                <div className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
                  v{pack.version} · {pack.extension} · {formatBytes(pack.sizeBytes)}
                </div>
                <div className="text-xs mt-1 flex items-center gap-1.5">
                  {pack.compatibility === 'supported' ? (
                    <span className="text-emerald-400">Compatible</span>
                  ) : pack.compatibility === 'experimental' ? (
                    <span className="text-amber-300">Experimental</span>
                  ) : (
                    <span className="text-rose-300">Check manifest</span>
                  )}
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-400">
                    {pack.source === 'builtin' ? 'Built-in' : 'Imported'}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-slate-400 line-clamp-2 flex-1">
              {pack.description}
            </p>

            <div className="pt-3 border-t border-white/[0.07] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setDetailPack(pack)}
                  className="h-9 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>Inspect</span>
                </button>
                {pack.source === 'builtin' && (
                  <button
                    type="button"
                    onClick={() => requestExport(pack)}
                    aria-label={`Export ${pack.name}`}
                    className="h-9 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-[var(--prism-accent)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export</span>
                  </button>
                )}
                {pack.source === 'imported' && (
                  <button
                    type="button"
                    onClick={() => onDeletePack(pack.id)}
                    aria-label={`Remove ${pack.name}`}
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <ToggleSwitch
                checked={pack.enabledInWorkspace}
                onChange={(next) => onTogglePack(pack.id, next)}
                label={`Queue ${pack.name}`}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Pack Inspector Modal */}
      {detailPack && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setDetailPack(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Inspect ${detailPack.name}`}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[#0D111A] border border-white/[0.12] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
              <h2 className="font-display text-lg font-semibold text-white truncate pr-2">
                {detailPack.name}
              </h2>
              <button
                type="button"
                aria-label="Close inspector"
                onClick={() => setDetailPack(null)}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-white/[0.03] border border-white/[0.08] p-4">
                <div>
                  <div className="text-slate-400">File</div>
                  <div className="text-white font-mono truncate mt-0.5">{detailPack.fileName}</div>
                </div>
                <div>
                  <div className="text-slate-400">Min Engine</div>
                  <div className="text-white font-mono mt-0.5">{detailPack.minBedrockVersion}</div>
                </div>
                <div>
                  <div className="text-slate-400">Version</div>
                  <div className="text-white font-mono mt-0.5">{detailPack.version}</div>
                </div>
                <div>
                  <div className="text-slate-400">Size</div>
                  <div className="text-white font-mono mt-0.5">{formatBytes(detailPack.sizeBytes)}</div>
                </div>
              </div>

              {detailPack.manifest ? (
                <div className="space-y-3">
                  <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">Manifest Validation</span>
                      <span className="font-mono text-emerald-300">
                        format_v{detailPack.manifest.formatVersion} · {detailPack.manifest.moduleTypes.join(', ') || 'resources'}
                      </span>
                    </div>
                    <div className="text-slate-400 pt-1">Manifest UUID</div>
                    <div className="font-mono text-white break-all">{detailPack.manifest.uuid}</div>
                    <div className="pt-2 space-y-1">
                      {detailPack.manifest.compatibilityNotes.map((note, idx) => (
                        <div key={idx} className="flex items-start gap-2 text-slate-300">
                          {detailPack.manifest?.compatibility === 'supported' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                          )}
                          <span>{note}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  {detailPack.manifest.sampleFiles.length > 0 && (
                    <div className="rounded-xl bg-white/[0.025] border border-white/[0.07] p-4">
                      <div className="text-slate-400 mb-2">
                        Archive entries ({detailPack.manifest.fileCount} files)
                      </div>
                      <div className="max-h-36 overflow-y-auto space-y-1 font-mono text-[11px] text-slate-300">
                        {detailPack.manifest.sampleFiles.map((f) => (
                          <div key={f} className="truncate">{f}</div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-slate-400 leading-relaxed">
                  Built-in PRISM pack template. Clicking Export generates a fresh format_version 2
                  manifest with unique UUIDs and your active profile settings.
                </p>
              )}
            </div>
            <div className="px-5 py-4 border-t border-white/[0.08] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDetailPack(null)}
                className="h-10 px-4 rounded-xl text-sm text-slate-300 hover:text-white cursor-pointer"
              >
                Close
              </button>
              {detailPack.source === 'builtin' && (
                <button
                  type="button"
                  onClick={() => {
                    const target = detailPack;
                    setDetailPack(null);
                    requestExport(target);
                  }}
                  className="h-10 px-4 rounded-xl prism-gradient-btn text-sm font-semibold cursor-pointer"
                >
                  Export .mcpack
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* World Protection Export Confirmation */}
      {pendingExport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setPendingExport(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Confirm safe pack export"
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0D111A] border border-white/[0.12] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
              <h2 className="font-display text-lg font-semibold text-white">Safe Pack Export</h2>
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              You are exporting <strong className="text-white">{pendingExport.name}</strong>. When
              importing into Minecraft Bedrock on Android, enable it in Global Resources or on a{' '}
              <strong className="text-white">copy of a test world</strong> first so primary worlds
              stay protected.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingExport(null)}
                className="h-10 px-4 rounded-xl text-sm text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingExport;
                  setPendingExport(null);
                  onExportBuiltinPack(target);
                }}
                className="h-10 px-5 rounded-xl prism-gradient-btn text-sm font-semibold cursor-pointer"
              >
                Download .mcpack
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
