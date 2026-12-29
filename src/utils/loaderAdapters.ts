import type { EnvironmentProbeResult } from './prismInstanceLogic';

export type AdapterStatus = 'ready' | 'exportable' | 'native_required';

export interface LoaderAdapterSpec {
  id: string;
  name: string;
  kind: 'resource_pack' | 'shader_pipeline' | 'native_arm64_host' | 'addon_bridge';
  status: AdapterStatus;
  license: string;
  minBedrock: string;
  summary: string;
  capabilityNote: string;
}

export interface ShaderPipelineConfig {
  enabled: boolean;
  vibrantVisuals: boolean;
  dynamicShadows: boolean;
  customBuffers: boolean;
  waterReflections: boolean;
  atmosphericFog: boolean;
  shadowResolution: 512 | 1024 | 2048;
  activeShaderPackName: string | null;
  materialBinCount: number;
}

export interface FloatingButtonConfig {
  id: 'zoom' | 'perspective' | 'hud_toggle' | 'screenshot' | 'hide_ui' | 'music_mute';
  label: string;
  enabled: boolean;
  sizePx: number;
  opacity: number;
  edge: 'left' | 'right';
}

export interface LaunchOptionsConfig {
  disableMusicOnLaunch: boolean;
  skipSplashTips: boolean;
  autoVerifyArm64: boolean;
  autoStageResourcePacks: boolean;
}

export const DEFAULT_SHADER_PIPELINE: ShaderPipelineConfig = {
  enabled: true,
  vibrantVisuals: true,
  dynamicShadows: true,
  customBuffers: false,
  waterReflections: true,
  atmosphericFog: true,
  shadowResolution: 1024,
  activeShaderPackName: null,
  materialBinCount: 0,
};

export const DEFAULT_FLOATING_BUTTONS: FloatingButtonConfig[] = [
  { id: 'zoom', label: 'Zoom', enabled: true, sizePx: 52, opacity: 88, edge: 'right' },
  { id: 'perspective', label: 'F5 Perspective', enabled: true, sizePx: 48, opacity: 82, edge: 'left' },
  { id: 'screenshot', label: 'Screenshot', enabled: true, sizePx: 46, opacity: 82, edge: 'right' },
  { id: 'hud_toggle', label: 'Toggle HUD', enabled: false, sizePx: 46, opacity: 78, edge: 'left' },
  { id: 'hide_ui', label: 'Hide UI (F1)', enabled: false, sizePx: 46, opacity: 76, edge: 'left' },
  { id: 'music_mute', label: 'Mute Music', enabled: true, sizePx: 46, opacity: 80, edge: 'right' },
];

export const DEFAULT_LAUNCH_OPTIONS: LaunchOptionsConfig = {
  disableMusicOnLaunch: false,
  skipSplashTips: true,
  autoVerifyArm64: true,
  autoStageResourcePacks: true,
};

export function resolveLoaderAdapters(probe: EnvironmentProbeResult | null): LoaderAdapterSpec[] {
  const hasVerifiedNativeLoader =
    Boolean(probe?.nativeLoaderPresent) &&
    probe?.nativeRuntimeCompatibility !== 'NO_VERIFIED_BACKEND' &&
    probe?.nativeCameraStatus !== 'NO_FOV_HOOK';
  const arm64Ok = Boolean(probe?.deviceArm64 && probe?.baseHasArm64Split);
  const isNativeAndroid = probe?.platform === 'android-native';

  return [
    {
      id: 'prism_native_arm64_host',
      name: 'ARM64 Host Loader Adapter',
      kind: 'native_arm64_host',
      status: hasVerifiedNativeLoader ? 'ready' : 'native_required',
      license: 'Documented Adapter Interface (Bring-Your-Own NDK Runtime)',
      minBedrock: '1.20.80',
      summary:
        'Modular adapter interface for a future verified, licensed ARM64 runtime; currently ships fail-closed (NO_FOV_HOOK).',
      capabilityNote: hasVerifiedNativeLoader
        ? 'Verified native libprism_loader.so runtime reported.'
        : probe?.nativeLoaderPresent
          ? 'libprism_loader.so foundation is bundled, but no verified Minecraft runtime backend is attached (NO_FOV_HOOK).'
          : isNativeAndroid
            ? arm64Ok
              ? 'ARM64 Bedrock base detected. No verified native camera/host backend is attached (NO_FOV_HOOK).'
              : 'Requires an ARM64 Android device, official Minecraft Bedrock ARM64 split APK, and a verified native runtime backend.'
            : 'Running in web browser. Native ARM64 ELF loading requires an Android build on device.',
    },
    {
      id: 'prism_shader_pipeline',
      name: 'Shader & MaterialBin Adapter',
      kind: 'shader_pipeline',
      status: 'exportable',
      license: 'Open JSON Configuration / User-Imported Shader Packs',
      minBedrock: '1.21.20',
      summary:
        'Stages RenderDragon shader configs (Vibrant Visuals, Dynamic Shadows, Custom Buffers) and inspects .material.bin entries in imported packs.',
      capabilityNote:
        'Exports valid prism_shader_pipeline.json and Bedrock fog/lighting overrides. Runtime material.bin injection requires a compatible native loader adapter.',
    },
    {
      id: 'prism_resource_pack_adapter',
      name: 'Resource Pack & Add-on Adapter',
      kind: 'resource_pack',
      status: 'ready',
      license: 'Official Minecraft Bedrock Format v2',
      minBedrock: '1.20.0',
      summary:
        'Generates and validates genuine .mcpack and .mcaddon archives with UI crosshairs, low-fire, fog, and performance overrides.',
      capabilityNote:
        'Fully operational in both web and Android APK builds without modifying the original game APK.',
    },
    {
      id: 'prism_shortcut_music_bridge',
      name: 'Launch Options & Shortcut Bridge',
      kind: 'addon_bridge',
      status: isNativeAndroid ? 'ready' : 'exportable',
      license: 'Android ShortcutManager + options.txt',
      minBedrock: '1.20.0',
      summary:
        'Writes audio_music:0 and view-distance drafts into PRISM workspace storage (not read by official Minecraft) and creates home-screen shortcuts.',
      capabilityNote: isNativeAndroid
        ? 'Native ShortcutManager and PRISM workspace storage folder available (Minecraft does not use this folder).'
        : 'Exports options.txt draft & shortcut spec JSON; home-screen pinning activates inside the Android APK.',
    },
  ];
}

export function buildShaderPipelineJson(config: ShaderPipelineConfig, bedrockVersion: string): string {
  return JSON.stringify(
    {
      schema: 'prism-shader-pipeline-v1',
      targetBedrockVersion: bedrockVersion,
      enabled: config.enabled,
      features: {
        vibrant_visuals: config.vibrantVisuals,
        dynamic_shadows: config.dynamicShadows,
        custom_buffers: config.customBuffers,
        water_reflections: config.waterReflections,
        atmospheric_fog: config.atmosphericFog,
      },
      shadow_map_resolution: config.shadowResolution,
      active_shader_pack: config.activeShaderPackName,
      detected_material_bins: config.materialBinCount,
      compatibility_policy:
        'Runtime .material.bin loading requires a compatible native loader adapter (e.g., licensed MaterialBinLoader integration).',
    },
    null,
    2
  );
}

export function buildFloatingControlsJson(buttons: FloatingButtonConfig[], profileName: string): string {
  return JSON.stringify(
    {
      schema: 'prism-floating-controls-v1',
      profile: profileName,
      buttons: buttons.map((b) => ({
        id: b.id,
        label: b.label,
        enabled: b.enabled,
        size_px: b.sizePx,
        opacity: b.opacity,
        edge: b.edge,
      })),
    },
    null,
    2
  );
}

export function applyMusicLaunchOption(optionsTxt: string, disableMusic: boolean): string {
  const value = disableMusic ? '0' : '1';
  if (/^audio_music\s*[:=]/m.test(optionsTxt)) {
    return optionsTxt.replace(/^audio_music\s*[:=].*$/m, `audio_music:${value}`);
  }
  return `${optionsTxt.trimEnd()}\naudio_music:${value}`;
}

export function isArm64Compatible(probe: EnvironmentProbeResult): {
  ok: boolean;
  reason: string;
} {
  if (probe.platform === 'web') {
    return {
      ok: false,
      reason: 'Browser mode cannot inspect local Android APKs. Run PRISM APK on an ARM64 Android phone.',
    };
  }
  if (!probe.deviceArm64) {
    return { ok: false, reason: 'Device does not report arm64-v8a ABI support.' };
  }
  if (!probe.officialMinecraftInstalled) {
    return { ok: false, reason: 'Official Minecraft Bedrock (com.mojang.minecraftpe) is not installed.' };
  }
  if (!probe.baseHasArm64Split) {
    return { ok: false, reason: 'Installed Minecraft package does not include an ARM64 native split.' };
  }
  return {
    ok: true,
    reason: `ARM64 Minecraft Bedrock v${probe.officialMinecraftVersion || 'detected'} verified as base.`,
  };
}
