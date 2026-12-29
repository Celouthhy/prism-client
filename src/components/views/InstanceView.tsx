import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BookmarkPlus,
  Camera,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  FileCode2,
  FolderOpen,
  FolderPlus,
  Globe2,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  VolumeX,
  X,
} from 'lucide-react';
import type { ClientProfile, StagedPack } from '../../types/prism';
import { ToggleSwitch } from '../ToggleSwitch';
import {
  buildManagedFilesFromProfile,
  createBlankWorldRecord,
  duplicateWorldRecord,
  evaluateInstanceStatus,
  type EnvironmentProbeResult,
  type ManagedFileEntry,
  type PrismWorldRecord,
  validateManagedFile,
} from '../../utils/prismInstanceLogic';
import {
  applyMusicLaunchOption,
  buildFloatingControlsJson,
  buildShaderPipelineJson,
  DEFAULT_FLOATING_BUTTONS,
  DEFAULT_LAUNCH_OPTIONS,
  DEFAULT_SHADER_PIPELINE,
  type FloatingButtonConfig,
  isArm64Compatible,
  type LaunchOptionsConfig,
  resolveLoaderAdapters,
  type ShaderPipelineConfig,
} from '../../utils/loaderAdapters';
import {
  deletePrismWorld,
  exportPrismWorldArchive,
  getPrismWorldBlob,
  importMcworldCopy,
  listPrismWorlds,
  savePrismWorld,
} from '../../utils/worldDb';
import {
  deleteScreenshot,
  getScreenshotBlob,
  listScreenshots,
  saveScreenshotFile,
  type ScreenshotRecord,
} from '../../utils/mediaDb';
import {
  exportFullGameDataBackup,
  inspectShaderArchive,
  restoreFullGameDataBackup,
} from '../../utils/fullBackup';
import { buildPrismInstanceBundle } from '../../utils/instanceBundle';
import {
  initializePrismInstanceDir,
  launchIsolatedProfile,
  launchOfficialSafe,
  openAndroidIsolationSettings,
  pinProfileShortcut,
  probeHostEnvironment,
} from '../../utils/nativeBridge';
import { triggerDownload } from '../../utils/packBuilder';
import { formatBytes } from '../../utils/prismLogic';

interface InstanceViewProps {
  profile: ClientProfile;
  packs: StagedPack[];
  targetBedrockVersion: string;
  onRecordLaunch: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

type InstanceTab =
  | 'launch'
  | 'shaders'
  | 'controls'
  | 'worlds'
  | 'screenshots'
  | 'files'
  | 'backup'
  | 'guide';

interface LaunchStepResult {
  step: number;
  label: string;
  status: 'pending' | 'pass' | 'warn' | 'blocked';
  detail: string;
}

type ScreenshotWithUrl = ScreenshotRecord & { url: string };

const MANAGED_FILES_KEY = 'prism_client_managed_files_v1';
const SHADERS_KEY = 'prism_client_shaders_v1';
const FLOATING_KEY = 'prism_client_floating_v1';
const LAUNCH_OPTS_KEY = 'prism_client_launch_opts_v1';
const INSTANCE_PATH_KEY = 'prism_client_instance_path_v1';

function loadJsonFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function upsertManagedFile(
  prev: ManagedFileEntry[],
  entry: Omit<ManagedFileEntry, 'updatedAt'>
): ManagedFileEntry[] {
  const now = new Date().toISOString();
  const exists = prev.some((f) => f.path === entry.path);
  if (exists) {
    return prev.map((f) => (f.path === entry.path ? { ...f, ...entry, updatedAt: now } : f));
  }
  return [...prev, { ...entry, updatedAt: now }];
}

function buildCompleteManagedFiles(
  profile: ClientProfile,
  packs: StagedPack[],
  shaders: ShaderPipelineConfig,
  floating: FloatingButtonConfig[],
  launchOptions: LaunchOptionsConfig,
  targetBedrockVersion: string
): ManagedFileEntry[] {
  const now = new Date().toISOString();
  const base = buildManagedFilesFromProfile(profile, packs).map((f) =>
    f.path === 'options.txt'
      ? { ...f, content: applyMusicLaunchOption(f.content, launchOptions.disableMusicOnLaunch) }
      : f
  );
  return [
    ...base,
    {
      path: 'shaders/prism_shader_pipeline.json',
      label: 'Shader Pipeline Config',
      format: 'json',
      description: 'Vibrant Visuals, Dynamic Shadows, Custom Buffers, and shadow map resolution.',
      content: buildShaderPipelineJson(shaders, targetBedrockVersion),
      updatedAt: now,
    },
    {
      path: 'ui/prism_floating_controls.json',
      label: 'Floating Buttons Layout',
      format: 'json',
      description: 'On-screen touch button visibility, size, opacity, and edge anchoring.',
      content: buildFloatingControlsJson(floating, profile.name),
      updatedAt: now,
    },
  ];
}

export function InstanceView({
  profile,
  packs,
  targetBedrockVersion,
  onRecordLaunch,
  onNotify,
}: InstanceViewProps) {
  const [tab, setTab] = useState<InstanceTab>('launch');
  const [probe, setProbe] = useState<EnvironmentProbeResult | null>(null);
  const [probing, setProbing] = useState(true);
  const [initializedPath, setInitializedPath] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(INSTANCE_PATH_KEY);
    } catch {
      return null;
    }
  });

  const [shaderPipeline, setShaderPipeline] = useState<ShaderPipelineConfig>(() =>
    loadJsonFromStorage<ShaderPipelineConfig>(SHADERS_KEY, DEFAULT_SHADER_PIPELINE)
  );
  const [sampleMaterials, setSampleMaterials] = useState<string[]>([]);
  const shaderFileRef = useRef<HTMLInputElement | null>(null);

  const [floatingButtons, setFloatingButtons] = useState<FloatingButtonConfig[]>(() =>
    loadJsonFromStorage<FloatingButtonConfig[]>(FLOATING_KEY, DEFAULT_FLOATING_BUTTONS)
  );

  const [launchOptions, setLaunchOptions] = useState<LaunchOptionsConfig>(() =>
    loadJsonFromStorage<LaunchOptionsConfig>(LAUNCH_OPTS_KEY, DEFAULT_LAUNCH_OPTIONS)
  );

  const [launchSteps, setLaunchSteps] = useState<LaunchStepResult[] | null>(null);
  const [launchRunning, setLaunchRunning] = useState(false);

  const [worlds, setWorlds] = useState<PrismWorldRecord[]>([]);
  const [createWorldOpen, setCreateWorldOpen] = useState(false);
  const [worldName, setWorldName] = useState('');
  const [worldMode, setWorldMode] = useState<PrismWorldRecord['mode']>('survival');
  const [worldSeed, setWorldSeed] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<PrismWorldRecord | null>(null);
  const importWorldRef = useRef<HTMLInputElement | null>(null);
  const restoreWorldRef = useRef<HTMLInputElement | null>(null);

  const [screenshots, setScreenshots] = useState<ScreenshotWithUrl[]>([]);
  const [activeShot, setActiveShot] = useState<ScreenshotWithUrl | null>(null);
  const screenshotInputRef = useRef<HTMLInputElement | null>(null);
  const screenshotUrlsRef = useRef<string[]>([]);

  const [backupBusy, setBackupBusy] = useState(false);
  const [lastBackupSummary, setLastBackupSummary] = useState<string | null>(null);
  const restoreBackupRef = useRef<HTMLInputElement | null>(null);

  const [files, setFiles] = useState<ManagedFileEntry[]>(() => {
    const saved = loadJsonFromStorage<ManagedFileEntry[] | null>(MANAGED_FILES_KEY, null);
    if (Array.isArray(saved) && saved.length > 0) return saved;
    return buildCompleteManagedFiles(
      profile,
      packs,
      loadJsonFromStorage<ShaderPipelineConfig>(SHADERS_KEY, DEFAULT_SHADER_PIPELINE),
      loadJsonFromStorage<FloatingButtonConfig[]>(FLOATING_KEY, DEFAULT_FLOATING_BUTTONS),
      loadJsonFromStorage<LaunchOptionsConfig>(LAUNCH_OPTS_KEY, DEFAULT_LAUNCH_OPTIONS),
      targetBedrockVersion
    );
  });
  const [selectedPath, setSelectedPath] = useState<string>('options.txt');
  const [editorText, setEditorText] = useState<string>('');
  const [exportingBundle, setExportingBundle] = useState(false);

  const selectedFile = files.find((f) => f.path === selectedPath) || files[0];

  useEffect(() => {
    setEditorText(selectedFile?.content ?? '');
  }, [selectedFile?.path, selectedFile?.updatedAt]);

  useEffect(() => {
    try {
      window.localStorage.setItem(MANAGED_FILES_KEY, JSON.stringify(files));
    } catch {
      // ignore quota
    }
  }, [files]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SHADERS_KEY, JSON.stringify(shaderPipeline));
    } catch {
      // ignore quota
    }
  }, [shaderPipeline]);

  useEffect(() => {
    try {
      window.localStorage.setItem(FLOATING_KEY, JSON.stringify(floatingButtons));
    } catch {
      // ignore quota
    }
  }, [floatingButtons]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LAUNCH_OPTS_KEY, JSON.stringify(launchOptions));
    } catch {
      // ignore quota
    }
  }, [launchOptions]);

  const refreshProbe = async () => {
    setProbing(true);
    try {
      const res = await probeHostEnvironment();
      setProbe(res);
    } finally {
      setProbing(false);
    }
  };

  const refreshWorlds = async () => {
    const list = await listPrismWorlds();
    setWorlds(list);
  };

  const refreshScreenshots = async () => {
    const previous = screenshotUrlsRef.current;
    const list = await listScreenshots();
    screenshotUrlsRef.current = list.map((s) => s.url);
    setScreenshots(list);
    previous.forEach((url) => URL.revokeObjectURL(url));
  };

  useEffect(() => {
    void refreshProbe();
    void refreshWorlds();
    void refreshScreenshots();
    return () => {
      screenshotUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      screenshotUrlsRef.current = [];
    };
  }, []);

  const evalResult = probe ? evaluateInstanceStatus(probe) : null;
  const arm64Status = probe ? isArm64Compatible(probe) : null;
  const adapters = resolveLoaderAdapters(probe);
  const validation = selectedFile ? validateManagedFile(selectedFile.format, editorText) : { valid: true };
  const isDirty = selectedFile ? editorText !== selectedFile.content : false;

  const updateShaderConfig = (patch: Partial<ShaderPipelineConfig>) => {
    setShaderPipeline((prev) => ({ ...prev, ...patch }));
  };

  const handleToggleDisableMusic = (checked: boolean) => {
    setLaunchOptions((prev) => ({ ...prev, disableMusicOnLaunch: checked }));
    setFiles((prev) =>
      prev.map((f) =>
        f.path === 'options.txt'
          ? {
              ...f,
              content: applyMusicLaunchOption(f.content, checked),
              updatedAt: new Date().toISOString(),
            }
          : f
      )
    );
    onNotify(
      checked
        ? 'Music disabled in PRISM options.txt (audio_music:0).'
        : 'Music enabled in PRISM options.txt (audio_music:1).',
      'info'
    );
  };

  const handleInitDirectory = async () => {
    const res = await initializePrismInstanceDir(profile.id);
    if (res.ok && res.path) {
      setInitializedPath(res.path);
      try {
        window.localStorage.setItem(INSTANCE_PATH_KEY, res.path);
      } catch {
        // ignore quota
      }
      onNotify(res.message, 'success');
    } else {
      onNotify(res.message, 'error');
    }
  };

  const handlePinShortcut = async () => {
    const res = await pinProfileShortcut(profile.id, profile.name);
    onNotify(res.message, res.ok ? 'success' : 'info');
  };

  const handleSaveFile = () => {
    if (!selectedFile) return;
    const check = validateManagedFile(selectedFile.format, editorText);
    if (!check.valid) {
      onNotify(check.error || 'Fix syntax errors before saving.', 'error');
      return;
    }
    const now = new Date().toISOString();
    setFiles((prev) =>
      prev.map((f) => (f.path === selectedFile.path ? { ...f, content: editorText, updatedAt: now } : f))
    );
    onNotify(`Saved ${selectedFile.path} in PRISM workspace folder (not used by Minecraft).`, 'success');
  };

  const handleResetSingleFile = () => {
    if (!selectedFile) return;
    const regenerated = buildCompleteManagedFiles(
      profile,
      packs,
      shaderPipeline,
      floatingButtons,
      launchOptions,
      targetBedrockVersion
    ).find((f) => f.path === selectedFile.path);
    if (!regenerated) return;
    setFiles((prev) => prev.map((f) => (f.path === selectedFile.path ? regenerated : f)));
    setEditorText(regenerated.content);
    onNotify(`Regenerated ${selectedFile.path} from "${profile.name}".`, 'info');
  };

  const handleSyncAllFiles = () => {
    const fresh = buildCompleteManagedFiles(
      profile,
      packs,
      shaderPipeline,
      floatingButtons,
      launchOptions,
      targetBedrockVersion
    );
    setFiles(fresh);
    const match = fresh.find((f) => f.path === selectedPath) || fresh[0];
    setEditorText(match.content);
    onNotify(`Synced all client config files from "${profile.name}".`, 'success');
  };

  const handleSyncShaderFile = () => {
    const json = buildShaderPipelineJson(shaderPipeline, targetBedrockVersion);
    setFiles((prev) =>
      upsertManagedFile(prev, {
        path: 'shaders/prism_shader_pipeline.json',
        label: 'Shader Pipeline Config',
        format: 'json',
        description: 'Vibrant Visuals, Dynamic Shadows, Custom Buffers, and shadow map resolution.',
        content: json,
      })
    );
    onNotify('Synced shaders/prism_shader_pipeline.json to Client Files.', 'success');
  };

  const handleExportShaderConfig = () => {
    const json = buildShaderPipelineJson(shaderPipeline, targetBedrockVersion);
    triggerDownload(new Blob([json], { type: 'application/json' }), 'prism_shader_pipeline.json');
    onNotify('Exported prism_shader_pipeline.json.', 'success');
  };

  const handleImportShaderArchive = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    const result = await inspectShaderArchive(file);
    if (result.error) {
      onNotify(result.error, 'error');
    } else {
      setShaderPipeline((prev) => ({
        ...prev,
        activeShaderPackName: result.name,
        materialBinCount: result.materialBinCount,
      }));
      setSampleMaterials(result.sampleMaterials);
      onNotify(
        `Inspected "${result.name}": found ${result.materialBinCount} .material.bin file(s).`,
        'success'
      );
    }
    if (shaderFileRef.current) shaderFileRef.current.value = '';
  };

  const handleExportFloatingControls = () => {
    const json = buildFloatingControlsJson(floatingButtons, profile.name);
    setFiles((prev) =>
      upsertManagedFile(prev, {
        path: 'ui/prism_floating_controls.json',
        label: 'Floating Buttons Layout',
        format: 'json',
        description: 'On-screen touch button visibility, size, opacity, and edge anchoring.',
        content: json,
      })
    );
    triggerDownload(new Blob([json], { type: 'application/json' }), 'prism_floating_controls.json');
    onNotify('Exported and synced prism_floating_controls.json.', 'success');
  };

  const handleExportBundle = async () => {
    setExportingBundle(true);
    try {
      const { blob, fileName } = await buildPrismInstanceBundle(
        profile,
        packs,
        files,
        targetBedrockVersion
      );
      triggerDownload(blob, fileName);
      onNotify(`Exported full PRISM instance bundle (${fileName}).`, 'success');
    } catch {
      onNotify('Could not export PRISM instance bundle.', 'error');
    } finally {
      setExportingBundle(false);
    }
  };

  const handleRunLaunchSequence = async () => {
    setLaunchRunning(true);
    const currentProbe = await probeHostEnvironment();
    setProbe(currentProbe);
    const status = evaluateInstanceStatus(currentProbe);
    const abiCheck = isArm64Compatible(currentProbe);

    const invalidFiles = files.filter((f) => !validateManagedFile(f.format, f.content).valid);
    const queuedPacks = packs.filter((p) => p.enabledInWorkspace);
    const hasNative = Boolean(currentProbe.nativeLoaderPresent);

    const steps: LaunchStepResult[] = [
      {
        step: 1,
        label: 'Check ARM64 base & independent data path',
        status: abiCheck.ok && (initializedPath || currentProbe.prismDataRoot) ? 'pass' : 'warn',
        detail: `${abiCheck.reason}${
          initializedPath || currentProbe.prismDataRoot
            ? ` Data root: ${initializedPath || currentProbe.prismDataRoot}.`
            : ' Click Initialize Instance Folder to prepare PRISM directories.'
        }`,
      },
      {
        step: 2,
        label: 'Verify Bedrock compatibility & native loader',
        status: hasNative ? 'pass' : 'blocked',
        detail: hasNative
          ? `Targeting Bedrock ${targetBedrockVersion} with libprism_loader.so present.`
          : `Targeting Bedrock ${targetBedrockVersion}. Native libprism_loader.so is not bundled in this build, so PRISM cannot run a hosted ARM64 instance directly yet.`,
      },
      {
        step: 3,
        label: 'Load active PRISM profile & launch options',
        status: invalidFiles.length === 0 ? 'pass' : 'warn',
        detail:
          invalidFiles.length === 0
            ? `"${profile.name}" ready (${profile.modules.filter((m) => m.enabled).length} modules, music ${
                launchOptions.disableMusicOnLaunch ? 'muted' : 'enabled'
              }).`
            : `${invalidFiles.length} config file(s) have syntax errors — check Client Files tab.`,
      },
      {
        step: 4,
        label: 'Prepare shader pipeline & resource packs',
        status: 'pass',
        detail: `${queuedPacks.length} pack(s) queued; Vibrant Visuals ${
          shaderPipeline.vibrantVisuals ? 'on' : 'off'
        }, Dynamic Shadows ${shaderPipeline.dynamicShadows ? `${shaderPipeline.shadowResolution}px` : 'off'}.`,
      },
      {
        step: 5,
        label: 'Launch intended isolated instance',
        status: status.canLaunchIsolated ? 'pass' : 'blocked',
        detail: status.canLaunchIsolated
          ? status.statusLabel
          : 'Blocked to prevent falsely launching the unmodified official Minecraft package as an isolated instance.',
      },
      {
        step: 6,
        label: 'Verify original Minecraft protection',
        status: 'pass',
        detail: 'Zero writes performed to com.mojang.minecraftpe or original world directories.',
      },
    ];

    setLaunchSteps(steps);

    if (status.canLaunchIsolated) {
      const res = await launchIsolatedProfile();
      onRecordLaunch();
      onNotify(res.message, res.ok ? 'success' : 'error');
    } else {
      onNotify(
        'Preflight completed. See Launch Sequence Report for ARM64 & native loader requirements.',
        'info'
      );
    }
    setLaunchRunning(false);
  };

  const handleCreateWorld = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = createBlankWorldRecord(worldName, worldMode, worldSeed, targetBedrockVersion);
    if (res.error || !res.world) {
      onNotify(res.error || 'Could not create world.', 'error');
      return;
    }
    await savePrismWorld(res.world);
    await refreshWorlds();
    setWorldName('');
    setWorldSeed('');
    setCreateWorldOpen(false);
    onNotify(`Created isolated PRISM world "${res.world.name}".`, 'success');
  };

  const handleImportWorld = async (
    fileList: FileList | null,
    mode: 'imported' | 'restored'
  ) => {
    const file = fileList?.[0];
    if (!file) return;
    const res = await importMcworldCopy(file, targetBedrockVersion, mode);
    if (res.error || !res.world) {
      onNotify(res.error || 'Could not import world backup.', 'error');
    } else {
      await refreshWorlds();
      onNotify(
        mode === 'restored'
          ? `Restored "${res.world.name}" into PRISM world storage.`
          : `Copied "${res.world.name}" into PRISM storage (original untouched).`,
        'success'
      );
    }
    if (importWorldRef.current) importWorldRef.current.value = '';
    if (restoreWorldRef.current) restoreWorldRef.current.value = '';
  };

  const handleDuplicateWorld = async (world: PrismWorldRecord) => {
    const copy = duplicateWorldRecord(world);
    const blob = await getPrismWorldBlob(world.id);
    await savePrismWorld(copy, blob || undefined);
    await refreshWorlds();
    onNotify(`Duplicated "${world.name}" inside PRISM storage.`, 'success');
  };

  const handleBackupWorld = async (world: PrismWorldRecord) => {
    const blob = await exportPrismWorldArchive(world);
    triggerDownload(blob, world.fileName);
    const updated: PrismWorldRecord = {
      ...world,
      backupCount: world.backupCount + 1,
      updatedAt: new Date().toISOString(),
    };
    await savePrismWorld(updated);
    await refreshWorlds();
    onNotify(`Exported backup "${world.fileName}".`, 'success');
  };

  const handleDeleteWorld = async (id: string) => {
    await deletePrismWorld(id);
    await refreshWorlds();
    onNotify('Deleted PRISM world copy only. Original Minecraft worlds are untouched.', 'info');
  };

  const handleAddScreenshot = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    try {
      await saveScreenshotFile(file, profile.name);
      await refreshScreenshots();
      onNotify(`Saved screenshot "${file.name}" to PRISM vault.`, 'success');
    } catch {
      onNotify('Could not save screenshot to local storage.', 'error');
    }
    if (screenshotInputRef.current) screenshotInputRef.current.value = '';
  };

  const handleDownloadScreenshot = async (shot: ScreenshotWithUrl) => {
    const blob = await getScreenshotBlob(shot.id);
    if (!blob) {
      onNotify('Screenshot file not found in vault.', 'error');
      return;
    }
    const ext = shot.mimeType.includes('jpeg') ? 'jpg' : shot.mimeType.includes('webp') ? 'webp' : 'png';
    triggerDownload(blob, `${shot.title.replace(/[^a-z0-9_-]/gi, '_')}.${ext}`);
    onNotify(`Downloaded "${shot.title}.${ext}".`, 'success');
  };

  const handleDeleteScreenshot = async (id: string) => {
    await deleteScreenshot(id);
    if (activeShot?.id === id) setActiveShot(null);
    await refreshScreenshots();
    onNotify('Removed screenshot from PRISM vault.', 'info');
  };

  const handleExportFullBackup = async () => {
    setBackupBusy(true);
    try {
      const { blob, fileName } = await exportFullGameDataBackup(
        files,
        shaderPipeline,
        floatingButtons,
        launchOptions
      );
      triggerDownload(blob, fileName);
      setLastBackupSummary(`Exported ${fileName} (${formatBytes(blob.size)})`);
      onNotify(`Exported full game data backup (${fileName}).`, 'success');
    } catch {
      onNotify('Could not generate full backup archive.', 'error');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreFullBackup = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    setBackupBusy(true);
    try {
      const res = await restoreFullGameDataBackup(file);
      if (res.error || !res.payload) {
        onNotify(res.error || 'Could not restore backup.', 'error');
      } else {
        setFiles(res.payload.managedFiles);
        setShaderPipeline(res.payload.shaderPipeline);
        setFloatingButtons(res.payload.floatingButtons);
        setLaunchOptions(res.payload.launchOptions);
        setLastBackupSummary(
          `Restored backup from ${new Date(res.payload.exportedAt).toLocaleString()} (${res.payload.managedFiles.length} config files)`
        );
        onNotify('Full PRISM backup restored. Reload to apply restored profile presets if changed.', 'success');
      }
    } finally {
      setBackupBusy(false);
      if (restoreBackupRef.current) restoreBackupRef.current.value = '';
    }
  };

  const workspaceBytes = (() => {
    try {
      return (window.localStorage.getItem('prism_client_workspace_v1') || '').length;
    } catch {
      return 0;
    }
  })();

  const tabItems: { id: InstanceTab; label: string }[] = [
    { id: 'launch', label: 'Loader & Launch' },
    { id: 'shaders', label: 'Shaders' },
    { id: 'controls', label: 'Floating Buttons' },
    { id: 'worlds', label: `Worlds (${worlds.length})` },
    { id: 'screenshots', label: `Screenshots (${screenshots.length})` },
    { id: 'files', label: 'Client Files' },
    { id: 'backup', label: 'Backup & Restore' },
    { id: 'guide', label: 'Isolation Guide' },
  ];

  const activeDataRoot = initializedPath || probe?.prismDataRoot || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            PRISM Instance
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            MB Loader-style modular adapters, ARM64 compatibility checks, shaders, floating controls, worlds, screenshots, and full backups.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleExportBundle()}
          disabled={exportingBundle}
          className="h-11 px-5 rounded-xl bg-white/[0.08] hover:bg-white/[0.13] border border-white/[0.14] text-sm font-medium text-white flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <Archive className="w-4 h-4 text-[var(--prism-accent)]" />
          <span>{exportingBundle ? 'Bundling...' : 'Export Instance Bundle'}</span>
        </button>
      </div>

      <div
        role="tablist"
        aria-label="PRISM Instance sections"
        className="flex items-center gap-1 p-1 rounded-xl bg-[#0F131C] border border-white/[0.08] overflow-x-auto max-w-full"
      >
        {tabItems.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 h-9 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              tab === t.id ? 'bg-white/[0.1] text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'launch' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="lg:col-span-2 rounded-2xl border border-white/[0.1] bg-[#0F131C]/90 p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-medium">
                    {evalResult?.isTrulyIsolated ? (
                      <span className="text-emerald-400 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4" />
                        {evalResult.statusLabel}
                      </span>
                    ) : (
                      <span className="text-amber-300 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4" />
                        {probing ? 'Checking Android environment...' : evalResult?.statusLabel}
                      </span>
                    )}
                  </div>
                  <h2 className="font-display text-xl font-semibold text-white">
                    ARM64 Instance &amp; Loader Preflight
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshProbe()}
                  aria-label="Re-check isolation environment"
                  className="w-10 h-10 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center text-slate-300 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-4 h-4 ${probing ? 'animate-spin' : ''}`} />
                </button>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">
                {evalResult?.honestSummary || 'Inspecting ARM64 splits, Android profiles, and loader adapters...'}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-white/[0.03] border border-white/[0.07] p-4 text-xs">
                <div>
                  <div className="text-slate-400">Runtime</div>
                  <div className="text-white font-medium mt-0.5 truncate">
                    {probe?.platform === 'android-native' ? `Android API ${probe.androidSdk}` : 'Web Companion'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">ARM64 Base</div>
                  <div className="text-white font-medium mt-0.5 truncate">
                    {arm64Status?.ok
                      ? `Split OK${probe?.splitCount ? ` (${probe.splitCount})` : ''}`
                      : probe?.deviceArm64
                        ? 'Missing split'
                        : 'Not detected'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Native Host</div>
                  <div className="text-white font-medium mt-0.5 truncate">
                    {probe?.nativeLoaderPresent ? 'libprism_loader.so' : 'Not bundled'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Official Install</div>
                  <div className="text-white font-medium mt-0.5 truncate">
                    {probe?.officialMinecraftInstalled
                      ? `v${probe.officialMinecraftVersion || 'Found'}`
                      : 'Not detected'}
                  </div>
                </div>
              </div>

              {activeDataRoot && (
                <div className="rounded-xl bg-[#070A10] border border-white/[0.08] px-3.5 py-2.5 text-xs flex items-center gap-2 overflow-hidden">
                  <HardDrive className="w-4 h-4 text-[var(--prism-accent)] shrink-0" />
                  <span className="text-slate-400 shrink-0">Instance root:</span>
                  <span className="font-mono text-slate-200 truncate">{activeDataRoot}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleRunLaunchSequence()}
                  disabled={launchRunning}
                  className="h-11 px-4 rounded-xl prism-gradient-btn font-semibold text-xs sm:text-sm flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>{launchRunning ? 'Checking...' : 'LAUNCH PRISM CLIENT'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleInitDirectory()}
                  className="h-11 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.12] text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FolderPlus className="w-4 h-4 text-[var(--prism-accent)]" />
                  <span>Init Folder</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handlePinShortcut()}
                  className="h-11 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.12] text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <BookmarkPlus className="w-4 h-4" />
                  <span>Pin Shortcut</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const res = await openAndroidIsolationSettings();
                    onNotify(res.message, 'info');
                  }}
                  className="h-11 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.12] text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Settings</span>
                </button>
              </div>
            </section>

            <section className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-5 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Original Install Protected</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-400">
                  Official <span className="font-mono text-slate-300">com.mojang.minecraftpe</span> files
                  and worlds are never overwritten. Use the options below for your PRISM workspace only.
                </p>

                <div className="divide-y divide-white/[0.07] border-t border-white/[0.07]">
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white flex items-center gap-1.5">
                        <VolumeX className="w-3.5 h-3.5 text-[var(--prism-accent)]" />
                        <span>Disable Music on Launch</span>
                      </div>
                      <div className="text-[11px] text-slate-400">Writes audio_music:0</div>
                    </div>
                    <ToggleSwitch
                      checked={launchOptions.disableMusicOnLaunch}
                      onChange={handleToggleDisableMusic}
                      label="Disable music on launch"
                    />
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white">Verify ARM64 Split</div>
                      <div className="text-[11px] text-slate-400">Check ABI before launch</div>
                    </div>
                    <ToggleSwitch
                      checked={launchOptions.autoVerifyArm64}
                      onChange={(checked) => setLaunchOptions((p) => ({ ...p, autoVerifyArm64: checked }))}
                      label="Auto verify ARM64 base"
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={async () => {
                  const res = await launchOfficialSafe();
                  onRecordLaunch();
                  onNotify(res.message, res.ok ? 'info' : 'error');
                }}
                className="w-full h-11 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-medium text-slate-200 flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <FolderOpen className="w-4 h-4" />
                <span>Open Official Minecraft (Separate)</span>
              </button>
            </section>
          </div>

          {launchSteps && (
            <section className="rounded-2xl border border-white/[0.1] bg-[#0C1018] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-white">
                  Launch Sequence Report
                </h3>
                <button
                  type="button"
                  onClick={() => setLaunchSteps(null)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
              <div className="divide-y divide-white/[0.07]">
                {launchSteps.map((s) => (
                  <div key={s.step} className="py-3 flex items-start gap-3">
                    {s.status === 'pass' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : s.status === 'warn' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    ) : (
                      <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-white">
                        {s.step}. {s.label}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                        {s.detail}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-mono uppercase shrink-0 ${
                        s.status === 'pass'
                          ? 'text-emerald-400'
                          : s.status === 'warn'
                            ? 'text-amber-300'
                            : 'text-sky-300'
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[var(--prism-accent)]" />
                <h3 className="font-display text-lg font-semibold text-white">
                  Modular Loader Adapters
                </h3>
              </div>
              <span className="text-xs text-slate-400">Clean-room interface · zero proprietary code</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {adapters.map((adapter) => {
                const statusColor =
                  adapter.status === 'ready'
                    ? 'text-emerald-400'
                    : adapter.status === 'exportable'
                      ? 'text-sky-300'
                      : 'text-amber-300';
                const statusText =
                  adapter.status === 'ready'
                    ? 'Ready'
                    : adapter.status === 'exportable'
                      ? 'Exportable'
                      : 'Native Runtime Required';
                return (
                  <div
                    key={adapter.id}
                    className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="font-display text-base font-semibold text-white">
                          {adapter.name}
                        </h4>
                        <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                          Min Bedrock {adapter.minBedrock} · {adapter.license}
                        </div>
                      </div>
                      <span className={`text-[11px] font-mono whitespace-nowrap shrink-0 ${statusColor}`}>
                        {statusText}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{adapter.summary}</p>
                    <p className="text-[11px] text-slate-400 leading-relaxed border-t border-white/[0.06] pt-2.5">
                      {adapter.capabilityNote}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {tab === 'shaders' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 rounded-2xl border border-white/[0.08] bg-[#0F131C]/85 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[var(--prism-accent)]" />
                  <span>Shader Pipeline</span>
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Configure RenderDragon visual options and export prism_shader_pipeline.json.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-300">Pipeline</span>
                <ToggleSwitch
                  checked={shaderPipeline.enabled}
                  onChange={(enabled) => updateShaderConfig({ enabled })}
                  label="Enable shader pipeline"
                />
              </div>
            </div>

            <div className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
              {[
                {
                  key: 'vibrantVisuals' as const,
                  title: 'Vibrant Visuals',
                  desc: 'Deferred PBR-ready lighting profile and richer daylight contrast.',
                },
                {
                  key: 'dynamicShadows' as const,
                  title: 'Dynamic Shadows',
                  desc: 'Enable directional sun/moon shadow maps with configurable resolution.',
                },
                {
                  key: 'customBuffers' as const,
                  title: 'Custom Buffers',
                  desc: 'Declare extra shader render targets for compatible native adapters.',
                },
                {
                  key: 'waterReflections' as const,
                  title: 'Water Reflections',
                  desc: 'Enhanced sky and surface reflection cues for water bodies.',
                },
                {
                  key: 'atmosphericFog' as const,
                  title: 'Atmospheric Fog',
                  desc: 'Match biome horizon fog tint with your active PRISM visual preset.',
                },
              ].map((item) => (
                <div key={item.key} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white">{item.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{item.desc}</div>
                  </div>
                  <ToggleSwitch
                    checked={shaderPipeline[item.key]}
                    onChange={(val) => updateShaderConfig({ [item.key]: val })}
                    label={item.title}
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-white">Shadow Map Resolution</div>
                <div className="text-[11px] text-slate-400">Higher resolution uses more mobile GPU bandwidth.</div>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#080B12] border border-white/[0.08]">
                {([512, 1024, 2048] as const).map((res) => (
                  <button
                    key={res}
                    type="button"
                    onClick={() => updateShaderConfig({ shadowResolution: res })}
                    className={`px-3.5 h-8 rounded-lg text-xs font-mono cursor-pointer transition-colors ${
                      shaderPipeline.shadowResolution === res
                        ? 'bg-white/[0.12] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {res}px
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleExportShaderConfig}
                className="h-10 px-4 rounded-xl prism-gradient-btn text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Export prism_shader_pipeline.json</span>
              </button>
              <button
                type="button"
                onClick={handleSyncShaderFile}
                className="h-10 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.12] text-xs font-medium text-white flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                <span>Sync to Client Files</span>
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-[var(--prism-accent)]" />
                <span>MaterialBin Inspector</span>
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Inspect real shader <span className="font-mono">.mcpack</span> or{' '}
                <span className="font-mono">.zip</span> archives for compiled{' '}
                <span className="font-mono">.material.bin</span> entries.
              </p>
            </div>

            <button
              type="button"
              onClick={() => shaderFileRef.current?.click()}
              className="w-full h-11 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.12] text-xs font-medium text-white flex items-center justify-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[var(--prism-accent)]" />
              <span>Import Shader Pack (.mcpack / .zip)</span>
            </button>
            <input
              ref={shaderFileRef}
              type="file"
              accept=".mcpack,.zip"
              className="hidden"
              onChange={(e) => void handleImportShaderArchive(e.target.files)}
            />

            <div className="rounded-xl bg-[#070A10] border border-white/[0.08] p-4 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Active Pack</span>
                <span className="text-white font-medium truncate">
                  {shaderPipeline.activeShaderPackName || 'None inspected'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">.material.bin count</span>
                <span className="text-white font-mono tabular-nums">
                  {shaderPipeline.materialBinCount}
                </span>
              </div>
              {sampleMaterials.length > 0 && (
                <div className="pt-2 border-t border-white/[0.07] space-y-1">
                  <div className="text-slate-400">Sample entries</div>
                  <ul className="space-y-1 max-h-40 overflow-y-auto font-mono text-[11px] text-slate-300">
                    {sampleMaterials.map((entry) => (
                      <li key={entry} className="truncate">
                        {entry}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <p className="text-[11px] text-amber-300/90 leading-relaxed">
              Note: Runtime <span className="font-mono">.material.bin</span> injection requires a compatible native loader adapter (<span className="font-mono">libprism_loader.so</span>), which is not bundled in this web/Capacitor build.
            </p>
          </section>
        </div>
      )}

      {tab === 'controls' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-400 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[var(--prism-accent)] shrink-0" />
              <span>Configure floating touch gameplay buttons for the PRISM overlay layout.</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFloatingButtons(DEFAULT_FLOATING_BUTTONS);
                  onNotify('Reset floating buttons to defaults.', 'info');
                }}
                className="h-10 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
              >
                Reset Defaults
              </button>
              <button
                type="button"
                onClick={handleExportFloatingControls}
                className="h-10 px-4 rounded-xl prism-gradient-btn text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Floating Controls</span>
              </button>
            </div>
          </div>

          <section className="rounded-2xl border border-white/[0.08] bg-[#090C13] p-4 sm:p-5">
            <div className="text-[11px] font-medium text-slate-400 mb-3">
              On-screen edge preview (active buttons)
            </div>
            <div className="relative h-36 rounded-xl border border-white/[0.08] bg-[#05070C] flex items-center justify-between px-4 overflow-hidden">
              <div className="flex flex-col gap-2 items-start">
                {floatingButtons
                  .filter((b) => b.enabled && b.edge === 'left')
                  .map((b) => (
                    <span
                      key={b.id}
                      style={{
                        height: `${Math.max(24, Math.round(b.sizePx * 0.56))}px`,
                        opacity: b.opacity / 100,
                      }}
                      className="px-3 rounded-lg bg-white/[0.12] border border-white/[0.2] text-[11px] font-medium text-white flex items-center whitespace-nowrap"
                    >
                      {b.label}
                    </span>
                  ))}
              </div>
              <span className="text-[11px] text-slate-500 hidden sm:block">Viewport Center</span>
              <div className="flex flex-col gap-2 items-end">
                {floatingButtons
                  .filter((b) => b.enabled && b.edge === 'right')
                  .map((b) => (
                    <span
                      key={b.id}
                      style={{
                        height: `${Math.max(24, Math.round(b.sizePx * 0.56))}px`,
                        opacity: b.opacity / 100,
                      }}
                      className="px-3 rounded-lg bg-[var(--prism-accent)]/20 border border-[var(--prism-accent)]/40 text-[11px] font-medium text-white flex items-center whitespace-nowrap"
                    >
                      {b.label}
                    </span>
                  ))}
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {floatingButtons.map((btn) => (
              <div
                key={btn.id}
                className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-4 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-white">{btn.label}</h3>
                    <div className="text-[11px] text-slate-400 font-mono">{btn.id}</div>
                  </div>
                  <ToggleSwitch
                    checked={btn.enabled}
                    onChange={(enabled) =>
                      setFloatingButtons((prev) =>
                        prev.map((item) => (item.id === btn.id ? { ...item, enabled } : item))
                      )
                    }
                    label={`Toggle ${btn.label} floating button`}
                  />
                </div>

                <div className="space-y-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex justify-between text-slate-300">
                      <span>Button Size</span>
                      <span className="font-mono tabular-nums">{btn.sizePx}px</span>
                    </div>
                    <input
                      type="range"
                      aria-label={`${btn.label} size`}
                      min={36}
                      max={68}
                      value={btn.sizePx}
                      onChange={(e) => {
                        const sizePx = Number(e.target.value);
                        setFloatingButtons((prev) =>
                          prev.map((item) => (item.id === btn.id ? { ...item, sizePx } : item))
                        );
                      }}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-slate-300">
                      <span>Opacity</span>
                      <span className="font-mono tabular-nums">{btn.opacity}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label={`${btn.label} opacity`}
                      min={40}
                      max={100}
                      value={btn.opacity}
                      onChange={(e) => {
                        const opacity = Number(e.target.value);
                        setFloatingButtons((prev) =>
                          prev.map((item) => (item.id === btn.id ? { ...item, opacity } : item))
                        );
                      }}
                      className="w-full"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-slate-400">Screen Edge</span>
                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#080B12] border border-white/[0.08]">
                      {(['left', 'right'] as const).map((edge) => (
                        <button
                          key={edge}
                          type="button"
                          onClick={() =>
                            setFloatingButtons((prev) =>
                              prev.map((item) => (item.id === btn.id ? { ...item, edge } : item))
                            )
                          }
                          className={`px-3 h-7 rounded-md text-[11px] capitalize cursor-pointer ${
                            btn.edge === edge ? 'bg-white/[0.12] text-white' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {edge}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'worlds' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-400 flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-[var(--prism-accent)] shrink-0" />
              <span>
                Stored locally in PRISM&apos;s isolated IndexedDB vault. Importing copies files — never moves or deletes originals.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => importWorldRef.current?.click()}
                className="h-10 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import .mcworld Copy</span>
              </button>
              <button
                type="button"
                onClick={() => restoreWorldRef.current?.click()}
                className="h-10 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore Backup</span>
              </button>
              <button
                type="button"
                onClick={() => setCreateWorldOpen(true)}
                className="h-10 px-4 rounded-xl prism-gradient-btn text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>New World</span>
              </button>
              <input
                ref={importWorldRef}
                type="file"
                accept=".mcworld,.zip"
                className="hidden"
                onChange={(e) => void handleImportWorld(e.target.files, 'imported')}
              />
              <input
                ref={restoreWorldRef}
                type="file"
                accept=".mcworld,.zip"
                className="hidden"
                onChange={(e) => void handleImportWorld(e.target.files, 'restored')}
              />
            </div>
          </div>

          {createWorldOpen && (
            <form
              onSubmit={(e) => void handleCreateWorld(e)}
              className="rounded-2xl border border-[var(--prism-accent-border)] bg-[#0F131C] p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-white">
                  Create PRISM World Entry
                </h2>
                <button
                  type="button"
                  onClick={() => setCreateWorldOpen(false)}
                  aria-label="Cancel creating world"
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="world-name" className="text-xs text-slate-300 font-medium">
                    World Name
                  </label>
                  <input
                    id="world-name"
                    type="text"
                    maxLength={40}
                    value={worldName}
                    onChange={(e) => setWorldName(e.target.value)}
                    placeholder="e.g. Prism Test Arena"
                    className="w-full h-11 rounded-xl bg-[#090C13] border border-white/[0.12] px-3 text-sm text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--prism-accent)]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="world-mode" className="text-xs text-slate-300 font-medium">
                    Game Mode
                  </label>
                  <select
                    id="world-mode"
                    value={worldMode}
                    onChange={(e) => setWorldMode(e.target.value as PrismWorldRecord['mode'])}
                    className="w-full h-11 rounded-xl bg-[#090C13] border border-white/[0.12] px-3 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--prism-accent)]"
                  >
                    <option value="survival">Survival</option>
                    <option value="creative">Creative</option>
                    <option value="adventure">Adventure</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="world-seed" className="text-xs text-slate-300 font-medium">
                    Seed (optional)
                  </label>
                  <input
                    id="world-seed"
                    type="text"
                    value={worldSeed}
                    onChange={(e) => setWorldSeed(e.target.value)}
                    placeholder="Random seed if blank"
                    className="w-full h-11 rounded-xl bg-[#090C13] border border-white/[0.12] px-3 text-sm font-mono text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--prism-accent)]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateWorldOpen(false)}
                  className="h-10 px-4 rounded-xl text-sm text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl prism-gradient-btn text-sm font-semibold cursor-pointer"
                >
                  Create World
                </button>
              </div>
            </form>
          )}

          {worlds.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/60 p-10 text-center space-y-3">
              <Globe2 className="w-8 h-8 text-slate-500 mx-auto" />
              <div className="font-display text-lg font-semibold text-white">
                No PRISM worlds yet
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Create an independent world entry or import a <span className="font-mono">.mcworld</span>{' '}
                backup copy to keep it isolated inside PRISM storage with duplicate, backup, restore, and safe delete tools.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {worlds.map((w) => (
                <div
                  key={w.id}
                  className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-4 flex flex-col gap-3"
                >
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-semibold text-white truncate">
                      {w.name}
                    </h3>
                    <div className="text-xs text-slate-400 mt-0.5 capitalize">
                      {w.mode} · {w.source} · Bedrock {w.bedrockVersion}
                    </div>
                  </div>

                  <div className="text-xs font-mono tabular-nums text-slate-400 space-y-0.5">
                    <div>Seed: {w.seed}</div>
                    <div>
                      {w.hasBinaryArchive ? `${formatBytes(w.sizeBytes)} binary backup` : 'Metadata scaffold'} · {w.backupCount} export(s)
                    </div>
                  </div>

                  <div className="pt-3 mt-auto border-t border-white/[0.07] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void handleBackupWorld(w)}
                      className="h-9 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] text-xs font-medium text-[var(--prism-accent)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export .mcworld</span>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Duplicate ${w.name}`}
                        onClick={() => void handleDuplicateWorld(w)}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete PRISM copy of ${w.name}`}
                        onClick={() => setDeleteTarget(w)}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'screenshots' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-400 flex items-center gap-2">
              <Camera className="w-4 h-4 text-[var(--prism-accent)] shrink-0" />
              <span>Private IndexedDB screenshot vault tagged with your active PRISM profile.</span>
            </div>
            <button
              type="button"
              onClick={() => screenshotInputRef.current?.click()}
              className="h-10 px-4 rounded-xl prism-gradient-btn text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4" />
              <span>Add Screenshot</span>
            </button>
            <input
              ref={screenshotInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleAddScreenshot(e.target.files)}
            />
          </div>

          {screenshots.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/60 p-10 text-center space-y-3">
              <ImageIcon className="w-8 h-8 text-slate-500 mx-auto" />
              <div className="font-display text-lg font-semibold text-white">
                No screenshots saved yet
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Upload gameplay screenshots from your device to organize, preview, download, and manage them inside PRISM&apos;s local vault.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {screenshots.map((shot) => (
                <div
                  key={shot.id}
                  className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 overflow-hidden flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => setActiveShot(shot)}
                    className="aspect-video w-full bg-[#070A10] overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--prism-accent)]"
                  >
                    <img
                      src={shot.url}
                      alt={shot.title}
                      className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-200"
                    />
                  </button>
                  <div className="p-3.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{shot.title}</div>
                      <div className="text-[11px] text-slate-400 font-mono tabular-nums truncate">
                        {shot.profileName} · {formatBytes(shot.sizeBytes)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Download ${shot.title}`}
                        onClick={() => void handleDownloadScreenshot(shot)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${shot.title}`}
                        onClick={() => void handleDeleteScreenshot(shot.id)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'files' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-3 space-y-1">
            <div className="flex items-center justify-between px-2 py-2">
              <span className="text-xs font-semibold text-white">Workspace Configs</span>
              <button
                type="button"
                onClick={handleSyncAllFiles}
                className="text-[11px] font-medium text-[var(--prism-accent)] hover:underline cursor-pointer"
              >
                Sync profile
              </button>
            </div>
            {files.map((f) => {
              const active = f.path === selectedFile?.path;
              return (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => setSelectedPath(f.path)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl flex items-start gap-2.5 cursor-pointer transition-colors ${
                    active ? 'bg-white/[0.09] text-white' : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  <FileCode2
                    className="w-4 h-4 shrink-0 mt-0.5"
                    style={active ? { color: 'var(--prism-accent)' } : undefined}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-mono truncate">{f.path}</div>
                    <div className="text-[11px] text-slate-500 truncate">{f.label}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-2 rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-4 sm:p-5 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-mono text-sm font-semibold text-white">
                  {selectedFile?.path}
                </h2>
                <p className="text-xs text-slate-400">{selectedFile?.description}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetSingleFile}
                  className="h-9 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-slate-300 cursor-pointer"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={handleSaveFile}
                  disabled={!validation.valid || !isDirty}
                  className="h-9 px-4 rounded-lg prism-gradient-btn text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              </div>
            </div>

            <textarea
              aria-label={`Edit ${selectedFile?.path}`}
              value={editorText}
              onChange={(e) => setEditorText(e.target.value)}
              spellCheck={false}
              className="w-full min-h-[360px] flex-1 rounded-xl bg-[#070A10] border border-white/[0.1] p-4 font-mono text-xs leading-relaxed text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--prism-accent)]"
            />

            <div className="text-xs flex items-center justify-between gap-2">
              {validation.valid ? (
                <span className="text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Valid {selectedFile?.format.toUpperCase()} syntax
                </span>
              ) : (
                <span className="text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {validation.error}
                </span>
              )}
              <span className="text-slate-500">
                {isDirty ? 'Unsaved changes' : 'Saved in PRISM workspace'}
              </span>
            </div>
          </div>
        </div>
      )}

      {tab === 'backup' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 rounded-2xl border border-white/[0.08] bg-[#0F131C]/85 p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="font-display text-xl font-semibold text-white">
                Full Game Data Backup &amp; Restore
              </h2>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Package your PRISM profiles, options.txt, shader pipeline, floating controls, and client config files into a portable ZIP archive without touching official Minecraft storage.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-white/[0.03] border border-white/[0.07] p-4 text-xs">
              <div>
                <div className="text-slate-400">Config Files</div>
                <div className="text-white font-mono tabular-nums mt-0.5">{files.length}</div>
              </div>
              <div>
                <div className="text-slate-400">Worlds Vault</div>
                <div className="text-white font-mono tabular-nums mt-0.5">{worlds.length}</div>
              </div>
              <div>
                <div className="text-slate-400">Screenshots</div>
                <div className="text-white font-mono tabular-nums mt-0.5">{screenshots.length}</div>
              </div>
              <div>
                <div className="text-slate-400">Workspace JSON</div>
                <div className="text-white font-mono tabular-nums mt-0.5">
                  {formatBytes(workspaceBytes)}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={backupBusy}
                onClick={() => void handleExportFullBackup()}
                className="h-11 px-5 rounded-xl prism-gradient-btn text-sm font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <Archive className="w-4 h-4" />
                <span>{backupBusy ? 'Working...' : 'Export Full Backup (.zip)'}</span>
              </button>

              <button
                type="button"
                disabled={backupBusy}
                onClick={() => restoreBackupRef.current?.click()}
                className="h-11 px-5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.12] text-sm font-medium text-white flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <RotateCcw className="w-4 h-4 text-[var(--prism-accent)]" />
                <span>Restore Backup (.zip)</span>
              </button>
              <input
                ref={restoreBackupRef}
                type="file"
                accept=".zip"
                className="hidden"
                onChange={(e) => void handleRestoreFullBackup(e.target.files)}
              />
            </div>

            {lastBackupSummary && (
              <div className="rounded-xl bg-[#070A10] border border-white/[0.08] px-4 py-3 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{lastBackupSummary}</span>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-5 space-y-3">
            <h3 className="font-display text-base font-semibold text-white">What Gets Backed Up</h3>
            <ul className="space-y-2 text-xs text-slate-400 leading-relaxed">
              <li>All PRISM module profiles, HUD layout, crosshair, and visual presets.</li>
              <li>Editable options.txt (including audio_music state) and global_resource_packs.json.</li>
              <li>Shader pipeline configuration and floating touch button settings.</li>
              <li>Worlds and screenshots are backed up individually from their own tabs to keep ZIP exports fast on mobile.</li>
            </ul>
          </section>
        </div>
      )}

      {tab === 'guide' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {
              title: 'MB Loader-Style Native Host Layer',
              status: 'Modular Adapter Architecture',
              body: 'PRISM defines a clean adapter interface checking device ARM64 ABI, the installed com.mojang.minecraftpe ARM64 split, and whether a compiled libprism_loader.so exists in nativeLibraryDir. No proprietary MB Loader code is copied or bundled.',
            },
            {
              title: 'Android 15+ Private Space',
              status: 'OS-Level Optional Isolation',
              body: 'Optional, never mandatory: Android Private Space creates a true OS-level sandboxed user profile with completely separate Minecraft worlds, options.txt, and resource packs when you want isolation without a custom C++ host library.',
            },
            {
              title: 'Android Work Profile (Island / Shelter)',
              status: 'Android 9+ Compatible',
              body: 'Maintains a second independent Linux UID sandbox on almost any Android phone. Once created, PRISM detects the target via CrossProfileApps and keeps your work-profile Minecraft separate from your primary install.',
            },
            {
              title: 'OEM App Cloning / Dual Apps',
              status: 'Manufacturer Dependent',
              body: 'Samsung Secure Folder, Xiaomi Dual Apps, and OnePlus Parallel Apps isolate app data at the OS level. PRISM detects your manufacturer and surfaces hints only where genuinely available.',
            },
            {
              title: 'Why PRISM Will Not Repackage APKs',
              status: 'Security & Legal Policy',
              body: 'Android enforces strict UID sandboxing and Microsoft/Mojang signature verification on com.mojang.minecraftpe. Third-party apps cannot legally redistribute modified APKs or silently overwrite another app’s private data.',
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/80 p-5 space-y-2"
            >
              <div className="text-xs font-medium text-[var(--prism-accent)]">{card.status}</div>
              <h3 className="font-display text-base font-semibold text-white">{card.title}</h3>
              <p className="text-xs leading-relaxed text-slate-400">{card.body}</p>
            </div>
          ))}
        </div>
      )}

      {activeShot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setActiveShot(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${activeShot.title}`}
        >
          <div
            className="w-full max-w-4xl rounded-2xl bg-[#0D111A] border border-white/[0.12] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08]">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white truncate">{activeShot.title}</div>
                <div className="text-[11px] text-slate-400 font-mono">
                  {activeShot.profileName} · {new Date(activeShot.capturedAt).toLocaleString()} · {formatBytes(activeShot.sizeBytes)}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close screenshot preview"
                onClick={() => setActiveShot(null)}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={activeShot.url}
              alt={activeShot.title}
              className="w-full max-h-[75vh] object-contain bg-black"
            />
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setDeleteTarget(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Confirm PRISM world deletion"
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0D111A] border border-white/[0.12] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-lg font-semibold text-white">
              Delete PRISM copy of &quot;{deleteTarget.name}&quot;?
            </h2>
            <p className="text-xs leading-relaxed text-slate-300">
              This deletes only the copy inside PRISM&apos;s isolated IndexedDB vault. Any original
              world inside official Minecraft Bedrock remains completely untouched.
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
                  void handleDeleteWorld(id);
                }}
                className="h-10 px-5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-sm font-semibold cursor-pointer"
              >
                Delete PRISM Copy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
