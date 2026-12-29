import type { EnvironmentProbeResult } from './prismInstanceLogic';

interface CapacitorPrismPlugin {
  probeEnvironment: () => Promise<EnvironmentProbeResult>;
  initializeInstanceDirectory: (opts: { profileId: string }) => Promise<{ initialized: boolean; instancePath: string }>;
  createProfileShortcut: (opts: { profileId: string; profileName: string }) => Promise<{ requested: boolean }>;
  launchOfficialMinecraft: () => Promise<{ launched: boolean; mode: string }>;
  launchInWorkProfile: () => Promise<{ launched: boolean; mode: string }>;
  openIsolationSettings: () => Promise<void>;
  getOverlayStatus: () => Promise<{ permitted: boolean; active: boolean }>;
  requestOverlayPermission: () => Promise<{ openedSettings: boolean; permitted: boolean }>;
  startOverlay: (opts: OverlayLaunchPayload) => Promise<{ active: boolean }>;
  stopOverlay: () => Promise<{ active: boolean }>;
  getNativeZoomStatus: () => Promise<NativeZoomStatus>;
  sendZoomCommand: (opts: {
    command: 'ZOOM_ENABLE' | 'ZOOM_DISABLE' | 'ZOOM_SET_LEVEL' | 'ZOOM_SET_MODE' | 'ZOOM_GET_STATUS';
    zoomLevel?: number;
    mode?: 'hold' | 'toggle';
  }) => Promise<NativeZoomStatus>;
}

export interface NativeZoomStatus {
  protocol?: string;
  ok: boolean;
  libraryLoaded?: boolean;
  abi?: string | null;
  command: string;
  cameraStatus: string;
  runtimeCompatibility: string;
  instanceVerified?: boolean;
  backendId?: string;
  zoomRequested?: boolean;
  zoomActive?: boolean;
  zoomLevel?: number;
  baseFov?: number;
  targetFov?: number;
  currentFov?: number;
  sensitivityMultiplier?: number;
  sensitivityApplied?: boolean;
  zoomMode?: 'hold' | 'toggle';
  errorCode?: string;
  message?: string;
}

export interface OverlayLaunchPayload {
  showCrosshair: boolean;
  showFps: boolean;
  showZoomButton?: boolean;
  zoomLevel?: number;
  zoomTransitionMs?: number;
  zoomSensitivityScale?: number;
  zoomMode?: 'hold' | 'toggle';
  crosshairStyle: string;
  crosshairColor: string;
  crosshairSize: number;
  crosshairGap: number;
  crosshairThickness: number;
  crosshairOpacity: number;
  centerDot: boolean;
}

function getNativePlugin(): CapacitorPrismPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: { PrismInstance?: CapacitorPrismPlugin };
    };
  }).Capacitor;
  if (cap?.isNativePlatform?.() && cap.Plugins?.PrismInstance) {
    return cap.Plugins.PrismInstance;
  }
  return null;
}

export async function probeHostEnvironment(): Promise<EnvironmentProbeResult> {
  const native = getNativePlugin();
  if (native) {
    try {
      return await native.probeEnvironment();
    } catch {
      // fall through to honest report
    }
  }

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isAndroidBrowser = /android/i.test(ua);
  return {
    platform: 'web',
    androidSdk: null,
    manufacturer: isAndroidBrowser ? 'Android Browser' : 'Desktop Web Browser',
    deviceArm64: false,
    officialMinecraftInstalled: false,
    officialMinecraftVersion: null,
    baseHasArm64Split: false,
    nativeLoaderPresent: false,
    prismDataRoot: null,
    userProfileCount: 1,
    hasCrossProfileTarget: false,
    oemCloneHint: null,
    isolationKind: 'web_companion',
  };
}

export async function initializePrismInstanceDir(
  profileId: string
): Promise<{ ok: boolean; path?: string; message: string }> {
  const native = getNativePlugin();
  if (!native) {
    return {
      ok: true,
      path: `indexeddb://prism_instances/${profileId}/games/com.mojang`,
      message: `Initialized virtual workspace folder for profile "${profileId}" (web companion).`,
    };
  }
  try {
    const res = await native.initializeInstanceDirectory({ profileId });
    return {
      ok: res.initialized,
      path: res.instancePath,
      message: res.initialized
        ? `Created PRISM workspace folder (not used by Minecraft): ${res.instancePath}`
        : 'Could not initialize PRISM workspace folder.',
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Failed to initialize directory.',
    };
  }
}

export async function pinProfileShortcut(
  profileId: string,
  profileName: string
): Promise<{ ok: boolean; message: string }> {
  const native = getNativePlugin();
  if (!native) {
    return {
      ok: false,
      message: 'Home-screen pinned shortcuts activate inside the PRISM Android APK (Android 8+).',
    };
  }
  try {
    const res = await native.createProfileShortcut({ profileId, profileName });
    return {
      ok: res.requested,
      message: res.requested
        ? `Shortcut request sent for "${profileName}". Confirm on your Android home screen.`
        : 'Launcher declined shortcut pinning.',
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Could not create shortcut.',
    };
  }
}

export async function launchOfficialSafe(): Promise<{ ok: boolean; message: string }> {
  const native = getNativePlugin();
  if (native) {
    try {
      await native.launchOfficialMinecraft();
      return { ok: true, message: 'Opened official Minecraft Bedrock (separate from PRISM workspace).' };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Official Minecraft Bedrock is not installed.',
      };
    }
  }

  const link = document.createElement('a');
  link.href = 'minecraft://';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  link.remove();
  return {
    ok: true,
    message: 'Sent minecraft:// launch request. On web, open on Android with Bedrock installed.',
  };
}

export async function launchIsolatedProfile(): Promise<{ ok: boolean; message: string }> {
  const native = getNativePlugin();
  if (!native) {
    return {
      ok: false,
      message: 'Isolated native loading requires the PRISM Android APK with a compatible host runtime.',
    };
  }
  try {
    await native.launchInWorkProfile();
    return { ok: true, message: 'Switched to your isolated Android profile.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Could not launch isolated profile.',
    };
  }
}

export async function openAndroidIsolationSettings(): Promise<{ ok: boolean; message: string }> {
  const native = getNativePlugin();
  if (!native) {
    return {
      ok: false,
      message: 'On Android, PRISM reads your installed Minecraft ARM64 base via PackageManager without modifying it.',
    };
  }
  try {
    await native.openIsolationSettings();
    return { ok: true, message: 'Opened Android Settings.' };
  } catch {
    return { ok: false, message: 'Could not open Android Settings.' };
  }
}

export async function getAndroidOverlayStatus(): Promise<{
  nativeSupported: boolean;
  permitted: boolean;
  active: boolean;
}> {
  const native = getNativePlugin();
  if (!native) return { nativeSupported: false, permitted: false, active: false };
  try {
    const res = await native.getOverlayStatus();
    return { nativeSupported: true, permitted: res.permitted, active: res.active };
  } catch {
    return { nativeSupported: true, permitted: false, active: false };
  }
}

export async function startAndroidOverlay(
  payload: OverlayLaunchPayload
): Promise<{ ok: boolean; needsPermission?: boolean; message: string }> {
  const native = getNativePlugin();
  if (!native) {
    return {
      ok: false,
      message: 'Live floating overlay over Minecraft runs inside the PRISM Android APK (SYSTEM_ALERT_WINDOW). Use the Test Bench below to preview your modules live right now.',
    };
  }
  try {
    const status = await native.getOverlayStatus();
    if (!status.permitted) {
      await native.requestOverlayPermission();
      return {
        ok: false,
        needsPermission: true,
        message: 'Opened Android "Display over other apps" setting. Enable PRISM CLIENT, then tap Start Overlay again.',
      };
    }
    await native.startOverlay(payload);
    return { ok: true, message: 'PRISM floating overlay started. Open Minecraft Bedrock now.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Could not start floating overlay.',
    };
  }
}

export async function stopAndroidOverlay(): Promise<{ ok: boolean; message: string }> {
  const native = getNativePlugin();
  if (!native) return { ok: true, message: 'Overlay stopped.' };
  try {
    await native.stopOverlay();
    return { ok: true, message: 'Stopped PRISM floating overlay.' };
  } catch {
    return { ok: false, message: 'Could not stop overlay.' };
  }
}

export async function getNativeZoomStatus(): Promise<NativeZoomStatus> {
  const native = getNativePlugin();
  if (!native) {
    return {
      ok: false,
      libraryLoaded: false,
      abi: null,
      command: 'ZOOM_GET_STATUS',
      cameraStatus: 'NO_FOV_HOOK',
      runtimeCompatibility: 'NO_VERIFIED_BACKEND',
      instanceVerified: false,
      backendId: 'none',
      zoomRequested: false,
      zoomActive: false,
      errorCode: 'WEB_COMPANION',
      message: 'libprism_loader.so runs inside the Android ARM64 APK only.',
    };
  }
  try {
    return await native.getNativeZoomStatus();
  } catch (err) {
    return {
      ok: false,
      libraryLoaded: false,
      command: 'ZOOM_GET_STATUS',
      cameraStatus: 'NO_FOV_HOOK',
      runtimeCompatibility: 'UNKNOWN',
      errorCode: 'JNI_BRIDGE_ERROR',
      message: err instanceof Error ? err.message : 'Could not query native loader.',
    };
  }
}

export async function sendNativeZoomCommand(opts: {
  command: 'ZOOM_ENABLE' | 'ZOOM_DISABLE' | 'ZOOM_SET_LEVEL' | 'ZOOM_SET_MODE' | 'ZOOM_GET_STATUS';
  zoomLevel?: number;
  mode?: 'hold' | 'toggle';
}): Promise<NativeZoomStatus> {
  const native = getNativePlugin();
  if (!native) {
    return {
      ok: false,
      libraryLoaded: false,
      command: opts.command,
      cameraStatus: 'NO_FOV_HOOK',
      runtimeCompatibility: 'NO_VERIFIED_BACKEND',
      errorCode: 'NO_FOV_HOOK',
      message: 'Native libprism_loader.so is only active inside the Android ARM64 APK.',
    };
  }
  try {
    return await native.sendZoomCommand(opts);
  } catch (err) {
    return {
      ok: false,
      command: opts.command,
      cameraStatus: 'NO_FOV_HOOK',
      runtimeCompatibility: 'UNKNOWN',
      errorCode: 'JNI_COMMAND_ERROR',
      message: err instanceof Error ? err.message : 'Native zoom command failed.',
    };
  }
}
