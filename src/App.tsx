/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import {
  AppSettings,
  ClientModule,
  ClientProfile,
  CrosshairConfig,
  EntityHighlightConfig,
  HudElementState,
  ModuleCategory,
  NavSection,
  PerformanceConfig,
  PrismWorkspaceState,
  StagedPack,
  VisualConfig,
  ZoomConfig,
} from './types/prism';
import { detectDeviceDiagnostics } from './utils/deviceInfo';
import {
  buildCrosshairMcpack,
  buildEntityHighlightMcpack,
  buildPerformanceMcpack,
  buildVisualMcpack,
  triggerDownload,
} from './utils/packBuilder';
import { deleteProfileSafe, duplicateProfile, renameProfile } from './utils/prismLogic';
import {
  estimateStorageUsageBytes,
  loadWorkspaceState,
  resetWorkspaceStorage,
  saveWorkspaceState,
} from './utils/storage';
import { ModuleConfigDrawer } from './components/ModuleConfigDrawer';
import { PrismLogo } from './components/PrismLogo';
import { SafeLaunchModal } from './components/SafeLaunchModal';
import { SidebarNav } from './components/SidebarNav';
import { ToastBanner, ToastMessage } from './components/ToastBanner';
import { HomeView } from './components/views/HomeView';
import { HudEditorView } from './components/views/HudEditorView';
import { InstanceView } from './components/views/InstanceView';
import { ModulesView } from './components/views/ModulesView';
import { PerformanceView } from './components/views/PerformanceView';
import { ProfilesView } from './components/views/ProfilesView';
import { ResourcePacksView } from './components/views/ResourcePacksView';
import { SettingsView } from './components/views/SettingsView';
import { VisualsView } from './components/views/VisualsView';

export default function App() {
  const [workspace, setWorkspace] = useState<PrismWorkspaceState>(() => loadWorkspaceState());
  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [configModuleId, setConfigModuleId] = useState<string | null>(null);
  const [launchOpen, setLaunchOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [storageInfo, setStorageInfo] = useState(() => estimateStorageUsageBytes());
  const toastCounter = useRef(1);
  const toastTimer = useRef<number | null>(null);

  const diagnostics = useMemo(() => detectDeviceDiagnostics(), []);

  // Persist workspace state to localStorage on change
  useEffect(() => {
    saveWorkspaceState(workspace);
    setStorageInfo(estimateStorageUsageBytes());
  }, [workspace]);

  // Apply accent theme & reduced motion preference to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-accent', workspace.settings.accentTheme);
    document.documentElement.classList.toggle('reduced-motion', workspace.settings.reducedMotion);
  }, [workspace.settings.accentTheme, workspace.settings.reducedMotion]);

  // Escape closes drawers and dialogs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfigModuleId(null);
        setLaunchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const notify = useCallback(
    (text: string, tone: 'info' | 'success' | 'error' = 'info') => {
      if (!workspace.settings.notificationsEnabled && tone === 'info') return;
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      setToast({ id: toastCounter.current++, text, tone });
      toastTimer.current = window.setTimeout(() => setToast(null), 3600);
    },
    [workspace.settings.notificationsEnabled]
  );

  const activeProfile =
    workspace.profiles.find((p) => p.id === workspace.activeProfileId) || workspace.profiles[0];

  const configModule = configModuleId
    ? activeProfile.modules.find((m) => m.id === configModuleId) || null
    : null;

  const updateActiveProfile = useCallback(
    (updater: (profile: ClientProfile) => ClientProfile) => {
      setWorkspace((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) =>
          p.id === prev.activeProfileId
            ? { ...updater(p), updatedAt: new Date().toISOString() }
            : p
        ),
      }));
    },
    []
  );

  const handleToggleModule = useCallback(
    (moduleId: string, enabled: boolean) => {
      updateActiveProfile((p) => {
        const nextModules = p.modules.map((m) => (m.id === moduleId ? { ...m, enabled } : m));
        const nextZoom = moduleId === 'zoom' ? { ...p.zoom, enabled } : p.zoom;
        const nextHighlight =
          moduleId === 'entity_highlight'
            ? { ...p.entityHighlight, enabled }
            : p.entityHighlight;
        return {
          ...p,
          modules: nextModules,
          zoom: nextZoom,
          entityHighlight: nextHighlight,
        };
      });
    },
    [updateActiveProfile]
  );

  const handleUpdateModuleSetting = useCallback(
    (moduleId: string, key: string, value: number | boolean | string) => {
      updateActiveProfile((p) => {
        const nextModules = p.modules.map((m) =>
          m.id === moduleId
            ? {
                ...m,
                settings: m.settings.map((s) => (s.key === key ? { ...s, value } : s)),
              }
            : m
        );
        let nextZoom = p.zoom;
        let nextVisuals = p.visuals;
        let nextCrosshair = p.crosshair;
        let nextHighlight = p.entityHighlight;

        if (moduleId === 'zoom') {
          if (key === 'zoomLevel') nextZoom = { ...nextZoom, zoomLevel: Number(value) };
          if (key === 'transitionMs') nextZoom = { ...nextZoom, transitionMs: Number(value) };
          if (key === 'sensitivityScale') nextZoom = { ...nextZoom, sensitivityScale: Number(value) };
          if (key === 'mobileButton') nextZoom = { ...nextZoom, showMobileButton: Boolean(value) };
        }
        if (moduleId === 'vibrant_mode') {
          if (key === 'saturation') nextVisuals = { ...nextVisuals, preset: 'custom', saturation: Number(value) };
          if (key === 'contrast') nextVisuals = { ...nextVisuals, preset: 'custom', contrast: Number(value) };
          if (key === 'fogReduction') nextVisuals = { ...nextVisuals, fogReduction: Boolean(value) };
        }
        if (moduleId === 'crosshair') {
          if (key === 'style') nextCrosshair = { ...nextCrosshair, style: value as CrosshairConfig['style'] };
          if (key === 'size') nextCrosshair = { ...nextCrosshair, size: Number(value) };
          if (key === 'gap') nextCrosshair = { ...nextCrosshair, gap: Number(value) };
          if (key === 'color') nextCrosshair = { ...nextCrosshair, color: String(value) };
        }
        if (moduleId === 'entity_highlight') {
          if (key === 'intensity') nextHighlight = { ...nextHighlight, intensity: Number(value) };
          if (key === 'hostileColor') nextHighlight = { ...nextHighlight, hostileColor: String(value) };
          if (key === 'passiveColor') nextHighlight = { ...nextHighlight, passiveColor: String(value) };
        }

        return {
          ...p,
          modules: nextModules,
          zoom: nextZoom,
          visuals: nextVisuals,
          crosshair: nextCrosshair,
          entityHighlight: nextHighlight,
        };
      });
    },
    [updateActiveProfile]
  );

  const handleBulkSetModules = (category: ModuleCategory | 'all', enabled: boolean) => {
    updateActiveProfile((p) => ({
      ...p,
      modules: p.modules.map((m) =>
        category === 'all' || m.category === category ? { ...m, enabled } : m
      ),
    }));
    notify(`Updated ${category === 'all' ? 'all' : category} modules.`, 'info');
  };

  const handleExportVisualPack = async () => {
    try {
      const { blob, fileName } = await buildVisualMcpack(
        activeProfile.visuals,
        activeProfile.zoom,
        workspace.settings.targetBedrockVersion
      );
      triggerDownload(blob, fileName);
      notify(`Downloaded ${fileName}. Import on a test world first.`, 'success');
    } catch {
      notify('Could not generate visual .mcpack archive.', 'error');
    }
  };

  const handleExportPerformancePack = async () => {
    try {
      const { blob, fileName } = await buildPerformanceMcpack(activeProfile.performance);
      triggerDownload(blob, fileName);
      notify(`Downloaded ${fileName}.`, 'success');
    } catch {
      notify('Could not generate performance .mcpack archive.', 'error');
    }
  };

  const handleExportCrosshairPack = async () => {
    try {
      const { blob, fileName } = await buildCrosshairMcpack(activeProfile.crosshair);
      triggerDownload(blob, fileName);
      notify(`Downloaded ${fileName}.`, 'success');
    } catch {
      notify('Could not generate crosshair .mcpack archive.', 'error');
    }
  };

  const handleExportHighlightPack = async () => {
    try {
      const { blob, fileName } = await buildEntityHighlightMcpack(activeProfile.entityHighlight);
      triggerDownload(blob, fileName);
      notify(`Downloaded ${fileName} (private worlds only).`, 'success');
    } catch {
      notify('Could not generate highlight .mcpack archive.', 'error');
    }
  };

  const handleExportBuiltinPack = (pack: StagedPack) => {
    if (pack.builderType === 'performance') {
      void handleExportPerformancePack();
    } else if (pack.builderType === 'crosshair') {
      void handleExportCrosshairPack();
    } else if (pack.builderType === 'highlight') {
      void handleExportHighlightPack();
    } else {
      void handleExportVisualPack();
    }
  };

  const handleUpdateVisuals = (visuals: VisualConfig) =>
    updateActiveProfile((p) => ({ ...p, visuals }));

  const handleUpdateZoom = (zoom: ZoomConfig) =>
    updateActiveProfile((p) => ({
      ...p,
      zoom,
      modules: p.modules.map((m) => (m.id === 'zoom' ? { ...m, enabled: zoom.enabled } : m)),
    }));

  const handleUpdateHighlight = (entityHighlight: EntityHighlightConfig) =>
    updateActiveProfile((p) => ({
      ...p,
      entityHighlight,
      modules: p.modules.map((m) =>
        m.id === 'entity_highlight' ? { ...m, enabled: entityHighlight.enabled } : m
      ),
    }));

  const handleUpdateCrosshair = (crosshair: CrosshairConfig) =>
    updateActiveProfile((p) => ({ ...p, crosshair }));

  const handleUpdatePerformance = (performance: PerformanceConfig) =>
    updateActiveProfile((p) => ({ ...p, performance }));

  const handleUpdateHudElements = (hudElements: HudElementState[]) =>
    updateActiveProfile((p) => ({ ...p, hudElements }));

  const handleUpdateSettings = (settings: AppSettings) => {
    setWorkspace((prev) => ({ ...prev, settings }));
  };

  const handleResetWorkspace = () => {
    const fresh = resetWorkspaceStorage();
    setWorkspace(fresh);
    setActiveSection('home');
    notify('PRISM workspace reset to defaults.', 'info');
  };

  const enabledModuleCount = activeProfile.modules.filter((m) => m.enabled).length;

  return (
    <div className="min-h-screen bg-[#080A0F] text-[#EAF0F7] relative overflow-x-hidden">
      {/* Subtle ambient background glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-45"
        style={{
          background:
            'radial-gradient(ellipse 60% 45% at 20% 0%, rgba(0,212,255,0.09), transparent 70%), radial-gradient(ellipse 55% 40% at 85% 15%, rgba(99,102,241,0.08), transparent 70%)',
        }}
      />

      <SidebarNav
        activeSection={activeSection}
        onSelect={setActiveSection}
        onOpenLaunch={() => setActiveSection('instance')}
        activeProfileName={activeProfile.name}
        enabledModuleCount={enabledModuleCount}
      />

      {/* Compact mobile top bar (single row, minimal height for 15% sticky budget) */}
      <header className="lg:hidden sticky top-0 z-30 h-13 px-4 flex items-center justify-between border-b border-white/[0.08] bg-[#0B0E16]/92 backdrop-blur-xl">
        <div className="flex items-center gap-2.5 min-w-0">
          <PrismLogo className="w-7 h-7 shrink-0" />
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
            PRISM CLIENT
          </span>
        </div>
        <button
          type="button"
          onClick={() => setActiveSection('instance')}
          className="h-9 px-3.5 rounded-lg prism-gradient-btn text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Launch</span>
        </button>
      </header>

      {/* Main Content Area */}
      <main className="relative z-10 lg:pl-64 pb-24 lg:pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 lg:pt-8">
          {activeSection === 'home' && (
            <HomeView
              profile={activeProfile}
              packs={workspace.packs}
              targetBedrockVersion={workspace.settings.targetBedrockVersion}
              diagnostics={diagnostics}
              lastLaunchTimestamp={workspace.lastLaunchTimestamp}
              onNavigate={setActiveSection}
              onOpenLaunch={() => setActiveSection('instance')}
              onToggleModule={handleToggleModule}
              onConfigureModule={(m) => setConfigModuleId(m.id)}
              onExportVisualPack={() => void handleExportVisualPack()}
            />
          )}

          {activeSection === 'instance' && (
            <InstanceView
              profile={activeProfile}
              packs={workspace.packs}
              targetBedrockVersion={workspace.settings.targetBedrockVersion}
              onRecordLaunch={() =>
                setWorkspace((prev) => ({
                  ...prev,
                  lastLaunchTimestamp: new Date().toISOString(),
                }))
              }
              onNotify={notify}
            />
          )}

          {activeSection === 'modules' && (
            <ModulesView
              profile={activeProfile}
              modules={activeProfile.modules}
              targetBedrockVersion={workspace.settings.targetBedrockVersion}
              onToggle={handleToggleModule}
              onConfigure={(m: ClientModule) => setConfigModuleId(m.id)}
              onBulkSet={handleBulkSetModules}
              onNotify={notify}
            />
          )}

          {activeSection === 'visuals' && (
            <VisualsView
              visuals={activeProfile.visuals}
              zoom={activeProfile.zoom}
              entityHighlight={activeProfile.entityHighlight}
              crosshair={activeProfile.crosshair}
              onUpdateVisuals={handleUpdateVisuals}
              onUpdateZoom={handleUpdateZoom}
              onUpdateHighlight={handleUpdateHighlight}
              onUpdateCrosshair={handleUpdateCrosshair}
              onExportVisualPack={() => void handleExportVisualPack()}
              onExportCrosshairPack={() => void handleExportCrosshairPack()}
              onExportHighlightPack={() => void handleExportHighlightPack()}
            />
          )}

          {activeSection === 'performance' && (
            <PerformanceView
              performance={activeProfile.performance}
              diagnostics={diagnostics}
              storageBytes={storageInfo.totalBytes}
              storageKeyCount={storageInfo.keyCount}
              onUpdatePerformance={handleUpdatePerformance}
              onExportPerformancePack={() => void handleExportPerformancePack()}
              onClearCache={handleResetWorkspace}
            />
          )}

          {activeSection === 'hud' && (
            <HudEditorView
              elements={activeProfile.hudElements}
              crosshair={activeProfile.crosshair}
              snapToGrid={workspace.settings.snapHudToGrid}
              onToggleSnap={(snap) =>
                handleUpdateSettings({ ...workspace.settings, snapHudToGrid: snap })
              }
              onUpdateElements={handleUpdateHudElements}
              onNotify={(msg) => notify(msg, 'info')}
            />
          )}

          {activeSection === 'packs' && (
            <ResourcePacksView
              packs={workspace.packs}
              targetBedrockVersion={workspace.settings.targetBedrockVersion}
              confirmBeforeExport={workspace.settings.confirmBeforePackExport}
              crosshair={activeProfile.crosshair}
              lowFireEnabled={activeProfile.modules.some((m) => m.id === 'low_fire' && m.enabled)}
              onAddPack={(pack) =>
                setWorkspace((prev) => ({ ...prev, packs: [pack, ...prev.packs] }))
              }
              onTogglePack={(id, enabled) =>
                setWorkspace((prev) => ({
                  ...prev,
                  packs: prev.packs.map((p) =>
                    p.id === id ? { ...p, enabledInWorkspace: enabled } : p
                  ),
                }))
              }
              onDeletePack={(id) => {
                setWorkspace((prev) => ({
                  ...prev,
                  packs: prev.packs.filter((p) => p.id !== id),
                }));
                notify('Removed pack from workspace.', 'info');
              }}
              onExportBuiltinPack={handleExportBuiltinPack}
              onNotify={notify}
            />
          )}

          {activeSection === 'profiles' && (
            <ProfilesView
              profiles={workspace.profiles}
              activeProfileId={workspace.activeProfileId}
              onSelectProfile={(id) => {
                setWorkspace((prev) => ({ ...prev, activeProfileId: id }));
                const chosen = workspace.profiles.find((p) => p.id === id);
                if (chosen) notify(`Switched to "${chosen.name}".`, 'info');
              }}
              onCreateProfile={(name, description, baseId) => {
                const source = workspace.profiles.find((p) => p.id === baseId) || activeProfile;
                const copy = duplicateProfile(source, name);
                copy.description = description;
                setWorkspace((prev) => ({
                  ...prev,
                  profiles: [...prev.profiles, copy],
                  activeProfileId: copy.id,
                }));
                notify(`Created and activated "${copy.name}".`, 'success');
              }}
              onDuplicateProfile={(profile) => {
                const copy = duplicateProfile(profile);
                setWorkspace((prev) => ({ ...prev, profiles: [...prev.profiles, copy] }));
                notify(`Duplicated "${profile.name}".`, 'success');
              }}
              onRenameProfile={(id, newName) => {
                setWorkspace((prev) => ({
                  ...prev,
                  profiles: renameProfile(prev.profiles, id, newName),
                }));
                notify('Profile renamed.', 'info');
              }}
              onDeleteProfile={(id) => {
                setWorkspace((prev) => {
                  const res = deleteProfileSafe(prev.profiles, prev.activeProfileId, id);
                  if (!res.deleted) return prev;
                  return {
                    ...prev,
                    profiles: res.profiles,
                    activeProfileId: res.activeProfileId,
                  };
                });
                notify('Profile deleted. Minecraft worlds are untouched.', 'info');
              }}
              onImportProfile={(profile) => {
                setWorkspace((prev) => ({
                  ...prev,
                  profiles: [...prev.profiles, profile],
                  activeProfileId: profile.id,
                }));
              }}
              onNotify={notify}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              settings={workspace.settings}
              diagnostics={diagnostics}
              storageBytes={storageInfo.totalBytes}
              profileCount={workspace.profiles.length}
              packCount={workspace.packs.length}
              onUpdateSettings={handleUpdateSettings}
              onResetWorkspace={handleResetWorkspace}
            />
          )}
        </div>
      </main>

      <ModuleConfigDrawer
        module={configModule}
        targetBedrockVersion={workspace.settings.targetBedrockVersion}
        onClose={() => setConfigModuleId(null)}
        onToggle={handleToggleModule}
        onUpdateSetting={handleUpdateModuleSetting}
      />

      <SafeLaunchModal
        open={launchOpen}
        onClose={() => setLaunchOpen(false)}
        profile={activeProfile}
        preferredMode={workspace.settings.preferredLaunchMode}
        onChangeMode={(mode) =>
          handleUpdateSettings({ ...workspace.settings, preferredLaunchMode: mode })
        }
        onRecordLaunch={() =>
          setWorkspace((prev) => ({ ...prev, lastLaunchTimestamp: new Date().toISOString() }))
        }
        onNotify={(msg) => notify(msg, 'info')}
        isAndroid={diagnostics.isAndroid}
      />

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
