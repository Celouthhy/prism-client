import type { ClientProfile, StagedPack } from '../types/prism';
import { generateUuid } from './prismLogic';

export type IsolationKind =
  | 'web_companion'
  | 'official_only'
  | 'secondary_profile_detected'
  | 'work_profile_launchable'
  | 'native_loader_ready';

export interface EnvironmentProbeResult {
  platform: 'android-native' | 'web';
  androidSdk: number | null;
  manufacturer: string;
  deviceArm64?: boolean;
  officialMinecraftInstalled: boolean;
  officialMinecraftVersion: string | null;
  officialMinecraftVersionCode?: number;
  baseHasArm64Split?: boolean;
  isSplitApk?: boolean;
  splitCount?: number;
  nativeLoaderPresent?: boolean;
  nativeLoaderLoaded?: boolean;
  nativeLoaderAbi?: string | null;
  nativeCameraStatus?: string;
  nativeRuntimeCompatibility?: string;
  prismDataRoot?: string | null;
  userProfileCount: number;
  hasCrossProfileTarget: boolean;
  oemCloneHint: string | null;
  isolationKind: IsolationKind;
}

export interface InstanceEvaluation {
  isTrulyIsolated: boolean;
  canLaunchIsolated: boolean;
  statusLabel: string;
  honestSummary: string;
  recommendedMethod: 'native_loader' | 'private_space' | 'work_profile' | 'oem_clone' | 'android_required';
}

export interface ManagedFileEntry {
  path: string;
  label: string;
  format: 'ini' | 'json';
  content: string;
  updatedAt: string;
  description: string;
}

export interface PrismWorldRecord {
  id: string;
  name: string;
  mode: 'survival' | 'creative' | 'adventure';
  seed: string;
  bedrockVersion: string;
  source: 'created' | 'imported' | 'duplicated' | 'restored';
  sizeBytes: number;
  hasBinaryArchive: boolean;
  fileName: string;
  createdAt: string;
  updatedAt: string;
  backupCount: number;
}

export function evaluateInstanceStatus(probe: EnvironmentProbeResult): InstanceEvaluation {
  if (probe.platform === 'web') {
    return {
      isTrulyIsolated: false,
      canLaunchIsolated: false,
      statusLabel: 'Web Companion (Not Isolated)',
      honestSummary:
        'A web browser cannot host or isolate an Android Minecraft installation. Manage worlds, edit options.txt/JSON files, and export PRISM bundles here, then install the PRISM APK on Android with a Work Profile or Private Space.',
      recommendedMethod: 'android_required',
    };
  }

  const nativeVerified =
    probe.nativeRuntimeCompatibility === 'VERIFIED' ||
    (probe.isolationKind === 'native_loader_ready' &&
      probe.nativeRuntimeCompatibility !== 'NO_VERIFIED_BACKEND' &&
      probe.nativeCameraStatus !== 'NO_FOV_HOOK');

  if (nativeVerified && probe.nativeLoaderPresent) {
    return {
      isTrulyIsolated: true,
      canLaunchIsolated: true,
      statusLabel: 'Native ARM64 Host Loader Ready',
      honestSummary:
        'A verified native libprism_loader.so runtime is present alongside your ARM64 Minecraft Bedrock base. PRISM can initialize and launch separate game storage unused by your official installation.',
      recommendedMethod: 'native_loader',
    };
  }

  if (probe.hasCrossProfileTarget && probe.isolationKind === 'work_profile_launchable') {
    return {
      isTrulyIsolated: true,
      canLaunchIsolated: true,
      statusLabel: 'Isolated Android Profile Ready',
      honestSummary:
        'Android reports a separate Work/Private profile accessible via CrossProfileApps. Install Minecraft Bedrock inside that profile to keep its worlds and app data completely separated from your primary install.',
      recommendedMethod: 'work_profile',
    };
  }

  if (probe.userProfileCount > 1 || probe.isolationKind === 'secondary_profile_detected') {
    return {
      isTrulyIsolated: true,
      canLaunchIsolated: false,
      statusLabel: 'Secondary Profile Detected',
      honestSummary:
        'Your device has multiple Android user profiles. Open that profile (or Private Space) to run an isolated Minecraft copy directly; Android prevents third-party apps from silently launching across non-managed users.',
      recommendedMethod:
        probe.androidSdk !== null && probe.androidSdk >= 35 ? 'private_space' : 'work_profile',
    };
  }

  if (probe.oemCloneHint) {
    return {
      isTrulyIsolated: false,
      canLaunchIsolated: false,
      statusLabel: probe.officialMinecraftInstalled ? 'Official Install Only' : 'No Instance Found',
      honestSummary: `Only one Android profile is active. PRISM will not disguise the official Minecraft package as a separate instance. Enable ${probe.oemCloneHint} or set up an Android Work Profile to isolate app data genuinely.`,
      recommendedMethod: 'oem_clone',
    };
  }

  return {
    isTrulyIsolated: false,
    canLaunchIsolated: false,
    statusLabel: probe.officialMinecraftInstalled ? 'Official Install Only' : 'No Instance Found',
    honestSummary:
      'No separate Android user profile or Private Space was detected. PRISM keeps its own workspace files and world backups separate here, and will never alter your original Minecraft installation.',
    recommendedMethod:
      probe.androidSdk !== null && probe.androidSdk >= 35 ? 'private_space' : 'work_profile',
  };
}

export function buildMinecraftOptionsTxt(profile: ClientProfile): string {
  const viewDistanceChunks = Math.max(4, Math.min(16, profile.performance.chunkDistanceTarget));
  const fov = Math.round(70 + (profile.zoom.zoomLevel <= 2 ? 0 : 0)); // keep standard baseline FOV
  const gamma = Math.max(0, Math.min(1, Number(((profile.visuals.brightness - 70) / 70).toFixed(2))));
  const fancy = profile.performance.preset === 'max_performance' ? 0 : 1;
  const smoothLighting = profile.performance.preset === 'max_performance' ? 0 : 1;
  const particles = profile.performance.reduceParticles ? 2 : 0; // 0 = all, 2 = minimal
  const sensModule = profile.modules.find((m) => m.id === 'sensitivity_profile');
  const lookSensSetting = sensModule?.settings.find((s) => s.key === 'lookSens');
  const lookSens = Number(lookSensSetting?.value ?? 58) / 100;

  return [
    `# Generated by PRISM CLIENT for profile: ${profile.name}`,
    `# Safe-instance options.txt template (does NOT modify original com.mojang.minecraftpe)`,
    `gfx_viewdistance_chunks:${viewDistanceChunks}`,
    `gfx_fov:${fov}`,
    `gfx_gamma:${gamma.toFixed(2)}`,
    `gfx_fancygraphics:${fancy}`,
    `gfx_smoothlighting:${smoothLighting}`,
    `gfx_entity_shadows:${profile.performance.entityShadowReduction ? 0 : 1}`,
    `gfx_particles:${particles}`,
    `gfx_vsync:1`,
    `gfx_fullscreen:1`,
    `ctrl_sensitivity2:${lookSens.toFixed(2)}`,
    `dev_show_coordinates:${profile.hudElements.some((h) => h.id === 'coords' && h.visible) ? 1 : 0}`,
    `prism_profile_name:${profile.name}`,
    `prism_visual_preset:${profile.visuals.preset}`,
  ].join('\n');
}

export function buildGlobalResourcePacksJson(packs: StagedPack[]): string {
  const active = packs
    .filter((p) => p.enabledInWorkspace)
    .map((p) => ({
      pack_id: p.manifest?.uuid || `prism-${p.id}`,
      version: p.version.split('.').map((n) => parseInt(n, 10) || 0).slice(0, 3),
      prism_name: p.name,
      prism_source: p.source,
    }));
  return JSON.stringify(active, null, 2);
}

export function buildManagedFilesFromProfile(
  profile: ClientProfile,
  packs: StagedPack[]
): ManagedFileEntry[] {
  const now = new Date().toISOString();
  return [
    {
      path: 'options.txt',
      label: 'Client Options (options.txt)',
      format: 'ini',
      description: 'View distance, gamma, particles, fancy graphics, and touch sensitivity.',
      content: buildMinecraftOptionsTxt(profile),
      updatedAt: now,
    },
    {
      path: 'global_resource_packs.json',
      label: 'Resource Pack Load Order',
      format: 'json',
      description: 'Ordered list of queued PRISM resource packs in your PRISM workspace folder (not used by Minecraft).',
      content: buildGlobalResourcePacksJson(packs),
      updatedAt: now,
    },
    {
      path: 'fogs/prism_atmosphere.json',
      label: 'Atmosphere & Fog Config',
      format: 'json',
      description: 'Controls fog distance and tint exported into PRISM Visuals .mcpack.',
      content: JSON.stringify(
        {
          format_version: '1.16.100',
          'minecraft:fog_settings': {
            description: { identifier: 'prism:atmosphere_default' },
            distance: {
              air: {
                fog_start: profile.visuals.fogReduction ? 0.86 : 0.62,
                fog_end: profile.visuals.fogReduction ? 1.0 : 0.96,
                fog_color:
                  profile.visuals.temperature > 6
                    ? '#E8C9A2'
                    : profile.visuals.temperature < -4
                      ? '#86C8F2'
                      : '#B8D8F8',
                render_distance_type: 'render',
              },
            },
          },
        },
        null,
        2
      ),
      updatedAt: now,
    },
    {
      path: 'ui/prism_hud_layout.json',
      label: 'HUD Overlay Layout',
      format: 'json',
      description: 'Normalized coordinates, scale, and visibility for each PRISM HUD widget.',
      content: JSON.stringify(
        {
          schema: 'prism-hud-layout-v1',
          profile: profile.name,
          elements: profile.hudElements,
        },
        null,
        2
      ),
      updatedAt: now,
    },
    {
      path: 'render_controllers/prism_highlight_config.json',
      label: 'Entity Highlight (Private Worlds)',
      format: 'json',
      description: 'Authorized private-world entity outline tints and intensity.',
      content: JSON.stringify(
        {
          private_worlds_only: !profile.entityHighlight.allowInMultiplayer,
          enabled: profile.entityHighlight.enabled,
          intensity: profile.entityHighlight.intensity,
          hostileColor: profile.entityHighlight.hostileColor,
          passiveColor: profile.entityHighlight.passiveColor,
          itemColor: profile.entityHighlight.itemColor,
        },
        null,
        2
      ),
      updatedAt: now,
    },
  ];
}

export function validateManagedFile(
  format: 'ini' | 'json',
  content: string
): { valid: boolean; error?: string } {
  if (format === 'json') {
    try {
      JSON.parse(content);
      return { valid: true };
    } catch (err) {
      return {
        valid: false,
        error: err instanceof Error ? err.message : 'Invalid JSON syntax.',
      };
    }
  }

  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (!trimmed.includes(':') && !trimmed.includes('=')) {
      return {
        valid: false,
        error: `Line ${i + 1}: expected "key:value" format ("${trimmed.slice(0, 32)}").`,
      };
    }
  }
  return { valid: true };
}

export function createBlankWorldRecord(
  name: string,
  mode: PrismWorldRecord['mode'],
  seed: string,
  bedrockVersion: string
): { world?: PrismWorldRecord; error?: string } {
  const cleaned = name.trim();
  if (!cleaned) return { error: 'Enter a world name first.' };
  if (cleaned.length > 40) return { error: 'World name must be 40 characters or fewer.' };
  const slug = cleaned.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'world';
  const now = new Date().toISOString();
  return {
    world: {
      id: `world-${generateUuid().slice(0, 8)}`,
      name: cleaned,
      mode,
      seed: seed.trim() || String(Math.floor(Math.random() * 900000000) + 100000),
      bedrockVersion,
      source: 'created',
      sizeBytes: 0,
      hasBinaryArchive: false,
      fileName: `${slug}.mcworld`,
      createdAt: now,
      updatedAt: now,
      backupCount: 0,
    },
  };
}

export function duplicateWorldRecord(source: PrismWorldRecord): PrismWorldRecord {
  const now = new Date().toISOString();
  const copyName = `${source.name} Copy`.slice(0, 40);
  const slug = copyName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'world_copy';
  return {
    ...source,
    id: `world-${generateUuid().slice(0, 8)}`,
    name: copyName,
    source: 'duplicated',
    fileName: `${slug}.mcworld`,
    createdAt: now,
    updatedAt: now,
    backupCount: 0,
  };
}
