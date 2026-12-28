import type { EnvironmentProbeResult } from './prismInstanceLogic';

interface CapacitorPrismPlugin {
  probeEnvironment: () => Promise<EnvironmentProbeResult>;
  initializeInstanceDirectory: (opts: { profileId: string }) => Promise<{ initialized: boolean; instancePath: string }>;
  createProfileShortcut: (opts: { profileId: string; profileName: string }) => Promise<{ requested: boolean }>;
  launchOfficialMinecraft: () => Promise<{ launched: boolean; mode: string }>;
  launchInWorkProfile: () => Promise<{ launched: boolean; mode: string }>;
  openIsolationSettings: () => Promise<void>;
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
        ? `Created isolated Android data directory: ${res.instancePath}`
        : 'Could not initialize PRISM instance directory.',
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
