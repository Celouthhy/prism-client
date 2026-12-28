import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ClientProfile } from '../../types/prism';
import { parseImportedProfile, serializeProfile } from '../../utils/prismLogic';
import { triggerDownload } from '../../utils/packBuilder';

interface ProfilesViewProps {
  profiles: ClientProfile[];
  activeProfileId: string;
  onSelectProfile: (id: string) => void;
  onCreateProfile: (name: string, description: string, baseId: string) => void;
  onDuplicateProfile: (profile: ClientProfile) => void;
  onRenameProfile: (id: string, newName: string) => void;
  onDeleteProfile: (id: string) => void;
  onImportProfile: (profile: ClientProfile) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function ProfilesView({
  profiles,
  activeProfileId,
  onSelectProfile,
  onCreateProfile,
  onDuplicateProfile,
  onRenameProfile,
  onDeleteProfile,
  onImportProfile,
  onNotify,
}: ProfilesViewProps) {
  const importRef = useRef<HTMLInputElement | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [baseId, setBaseId] = useState(activeProfileId);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ClientProfile | null>(null);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim();
    if (!cleaned) {
      onNotify('Enter a profile name first.', 'error');
      return;
    }
    onCreateProfile(
      cleaned,
      newDesc.trim() || 'Custom PRISM client configuration.',
      baseId
    );
    setNewName('');
    setNewDesc('');
    setCreateOpen(false);
  };

  const handleExport = (profile: ClientProfile) => {
    const blob = new Blob([serializeProfile(profile)], { type: 'application/json' });
    const slug = profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    triggerDownload(blob, `prism_profile_${slug}.json`);
    onNotify(`Exported "${profile.name}" as JSON.`, 'success');
  };

  const handleImport = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = parseImportedProfile(text);
      if (result.error || !result.profile) {
        onNotify(result.error || 'Could not import profile.', 'error');
      } else {
        onImportProfile(result.profile);
        onNotify(`Imported profile "${result.profile.name}".`, 'success');
      }
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Profiles
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Independent module, visual, zoom, and HUD setups. Deleting a profile never touches Minecraft worlds.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="h-11 px-4 rounded-xl bg-[#0F131C] border border-white/[0.1] hover:bg-white/[0.06] text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            <span>Import JSON</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setBaseId(activeProfileId);
              setCreateOpen(true);
            }}
            className="h-11 px-5 rounded-xl prism-gradient-btn font-semibold text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New Profile</span>
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => handleImport(e.target.files)}
          />
        </div>
      </div>

      {/* Clear Instance & Compatibility State Model */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="rounded-xl border border-white/[0.08] bg-[#0F131C]/75 p-3.5 space-y-1">
          <div className="font-semibold text-white">1. Detected</div>
          <p className="text-slate-400 leading-relaxed">
            Android PackageManager found <span className="font-mono text-slate-300">com.mojang.minecraftpe</span> and read its ABI/version without touching its files.
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#0F131C]/75 p-3.5 space-y-1">
          <div className="font-semibold text-cyan-300">2. Initialized</div>
          <p className="text-slate-400 leading-relaxed">
            PRISM created its own workspace folder for configs, packs, and backups. This alone does not isolate official Minecraft storage.
          </p>
        </div>
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.05] p-3.5 space-y-1">
          <div className="font-semibold text-amber-300">3. Verified</div>
          <p className="text-slate-300 leading-relaxed">
            Confirmed separate Bedrock storage plus verified native backend. Currently unavailable on single-profile Android (<span className="font-mono">NO_FOV_HOOK</span>).
          </p>
        </div>
      </div>

      {/* Create profile panel */}
      {createOpen && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-[var(--prism-accent-border)] bg-[#0F131C] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">Create Profile</h2>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              aria-label="Cancel creating profile"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="new-prof-name" className="text-xs text-slate-300 font-medium">
                Profile Name
              </label>
              <input
                id="new-prof-name"
                type="text"
                maxLength={32}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Arena PvP"
                className="w-full h-11 rounded-xl bg-[#090C13] border border-white/[0.12] px-3 text-sm text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--prism-accent)]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="new-prof-desc" className="text-xs text-slate-300 font-medium">
                Description
              </label>
              <input
                id="new-prof-desc"
                type="text"
                maxLength={80}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Short note about this setup"
                className="w-full h-11 rounded-xl bg-[#090C13] border border-white/[0.12] px-3 text-sm text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--prism-accent)]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="new-prof-base" className="text-xs text-slate-300 font-medium">
                Clone From
              </label>
              <select
                id="new-prof-base"
                value={baseId}
                onChange={(e) => setBaseId(e.target.value)}
                className="w-full h-11 rounded-xl bg-[#090C13] border border-white/[0.12] px-3 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--prism-accent)]"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="h-10 px-4 rounded-xl text-sm text-slate-300 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-10 px-5 rounded-xl prism-gradient-btn text-sm font-semibold cursor-pointer"
            >
              Create Profile
            </button>
          </div>
        </form>
      )}

      {/* Profile Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {profiles.map((profile) => {
          const isActive = profile.id === activeProfileId;
          const activeMods = profile.modules.filter((m) => m.enabled).length;
          const visibleHud = profile.hudElements.filter((h) => h.visible).length;
          const isEditing = editingId === profile.id;

          return (
            <div
              key={profile.id}
              className={`rounded-2xl border p-5 flex flex-col gap-4 transition-colors ${
                isActive
                  ? 'bg-[#121928] border-[var(--prism-accent-border)]'
                  : 'bg-[#0F131C]/80 border-white/[0.08]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                {isEditing ? (
                  <div className="flex items-center gap-1.5 flex-1">
                    <input
                      type="text"
                      value={editValue}
                      maxLength={32}
                      autoFocus
                      onChange={(e) => setEditValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          onRenameProfile(profile.id, editValue);
                          setEditingId(null);
                        } else if (e.key === 'Escape') {
                          setEditingId(null);
                        }
                      }}
                      className="h-9 flex-1 rounded-lg bg-[#090C13] border border-white/[0.18] px-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--prism-accent)]"
                    />
                    <button
                      type="button"
                      aria-label="Save profile name"
                      onClick={() => {
                        onRenameProfile(profile.id, editValue);
                        setEditingId(null);
                      }}
                      className="w-9 h-9 rounded-lg bg-[var(--prism-accent-soft)] text-[var(--prism-accent)] flex items-center justify-center cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-semibold text-white truncate">
                      {profile.name}
                    </h3>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {isActive ? (
                        <span className="text-[var(--prism-accent)] font-medium">Active</span>
                      ) : (
                        <span>{profile.isBuiltIn ? 'Preset' : 'Custom'}</span>
                      )}
                      <span className="mx-1.5 text-slate-600">·</span>
                      <span className="capitalize">{profile.visuals.preset.replace('_', ' ')}</span>
                    </div>
                  </div>
                )}

                {!isEditing && (
                  <button
                    type="button"
                    aria-label={`Rename ${profile.name}`}
                    onClick={() => {
                      setEditingId(profile.id);
                      setEditValue(profile.name);
                    }}
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <p className="text-xs text-slate-400 leading-relaxed flex-1">
                {profile.description}
              </p>

              <div className="flex items-center gap-3 text-xs text-slate-300 font-mono tabular-nums pt-2 border-t border-white/[0.07]">
                <span>{activeMods} modules</span>
                <span className="text-slate-600">·</span>
                <span>{visibleHud} HUD</span>
                <span className="text-slate-600">·</span>
                <span>{profile.zoom.zoomLevel.toFixed(1)}x zoom</span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectProfile(profile.id)}
                  disabled={isActive}
                  className={`h-10 px-4 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-[var(--prism-accent-soft)] text-[var(--prism-accent)] cursor-default'
                      : 'prism-gradient-btn'
                  }`}
                >
                  {isActive ? 'Selected' : 'Activate'}
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Duplicate ${profile.name}`}
                    onClick={() => onDuplicateProfile(profile)}
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Export ${profile.name}`}
                    onClick={() => handleExport(profile)}
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  {profiles.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Delete ${profile.name}`}
                      onClick={() => setDeleteTarget(profile)}
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setDeleteTarget(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Confirm profile deletion"
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0D111A] border border-white/[0.12] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-lg font-semibold text-white">
              Delete "{deleteTarget.name}"?
            </h2>
            <p className="text-xs leading-relaxed text-slate-300">
              This removes only the PRISM configuration profile. None of your Minecraft worlds or
              exported .mcpack files are affected.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-10 px-4 rounded-xl text-sm text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = deleteTarget.id;
                  setDeleteTarget(null);
                  onDeleteProfile(id);
                }}
                className="h-10 px-5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-sm font-semibold cursor-pointer"
              >
                Delete Profile
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
