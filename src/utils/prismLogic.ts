import type {
  ClientProfile,
  CompatibilityLevel,
  PackManifestSummary,
  VisualConfig,
  VisualPresetId,
} from '../types/prism';

export function generateUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function compareVersions(a: string, b: string): number {
  const partsA = a.split('.').map((n) => parseInt(n, 10) || 0);
  const partsB = b.split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < len; i++) {
    const va = partsA[i] ?? 0;
    const vb = partsB[i] ?? 0;
    if (va < vb) return -1;
    if (va > vb) return 1;
  }
  return 0;
}

export function evaluateCompatibility(
  targetVersion: string,
  minBedrockVersion: string,
  declaredLevel: CompatibilityLevel
): { level: CompatibilityLevel; reason: string } {
  if (declaredLevel === 'restricted') {
    return {
      level: 'restricted',
      reason: 'Limited to private worlds or servers that explicitly permit add-on overlays.',
    };
  }
  if (compareVersions(targetVersion, minBedrockVersion) < 0) {
    return {
      level: 'experimental',
      reason: `Requires Bedrock ${minBedrockVersion}+ (current target: ${targetVersion}).`,
    };
  }
  if (declaredLevel === 'experimental') {
    return {
      level: 'experimental',
      reason: `Uses preview Bedrock rendering/API features on ${targetVersion}.`,
    };
  }
  return {
    level: 'supported',
    reason: `Compatible with Bedrock ${targetVersion} using standard resource pack APIs.`,
  };
}

export const VISUAL_PRESET_VALUES: Record<
  Exclude<VisualPresetId, 'custom'>,
  Pick<VisualConfig, 'saturation' | 'contrast' | 'brightness' | 'temperature' | 'bloomGlow' | 'fogReduction'>
> = {
  prism_vibrant: {
    saturation: 128,
    contrast: 108,
    brightness: 104,
    temperature: -4,
    bloomGlow: 32,
    fogReduction: true,
  },
  ultra_color: {
    saturation: 158,
    contrast: 116,
    brightness: 106,
    temperature: 2,
    bloomGlow: 55,
    fogReduction: true,
  },
  natural: {
    saturation: 102,
    contrast: 101,
    brightness: 100,
    temperature: 0,
    bloomGlow: 8,
    fogReduction: false,
  },
  cinematic: {
    saturation: 112,
    contrast: 122,
    brightness: 96,
    temperature: 14,
    bloomGlow: 42,
    fogReduction: false,
  },
  performance: {
    saturation: 100,
    contrast: 100,
    brightness: 104,
    temperature: 0,
    bloomGlow: 0,
    fogReduction: true,
  },
};

export function applyVisualPreset(
  current: VisualConfig,
  preset: VisualPresetId
): VisualConfig {
  if (preset === 'custom') {
    return { ...current, preset: 'custom' };
  }
  return {
    ...current,
    ...VISUAL_PRESET_VALUES[preset],
    preset,
  };
}

export function getVisualFilterCss(visuals: VisualConfig): string {
  const sat = Math.max(50, Math.min(180, visuals.saturation));
  const con = Math.max(70, Math.min(150, visuals.contrast));
  const bri = Math.max(70, Math.min(140, visuals.brightness));
  const temp = Math.max(-30, Math.min(30, visuals.temperature));
  const hueRotate = temp < 0 ? temp * 0.45 : temp * -0.18;
  const sepia = temp > 0 ? Math.min(18, temp * 0.55) : 0;
  return `saturate(${sat}%) contrast(${con}%) brightness(${bri}%) sepia(${sepia.toFixed(1)}%) hue-rotate(${hueRotate.toFixed(1)}deg)`;
}

export function clampZoomLevel(value: number): number {
  if (!Number.isFinite(value)) return 2.5;
  return Math.round(Math.max(1.5, Math.min(6.0, value)) * 10) / 10;
}

export function computeZoomFov(baseFov: number, zoomLevel: number): number {
  const clamped = clampZoomLevel(zoomLevel);
  return Math.round((baseFov / clamped) * 10) / 10;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb < 10 ? 2 : 1)} MB`;
}

export function parsePackExtension(filename: string): 'mcpack' | 'mcaddon' | null {
  const lower = filename.trim().toLowerCase();
  if (lower.endsWith('.mcpack')) return 'mcpack';
  if (lower.endsWith('.mcaddon')) return 'mcaddon';
  if (lower.endsWith('.zip')) return 'mcpack';
  return null;
}

export function validateManifest(
  raw: unknown,
  targetBedrockVersion = '1.21.60'
): { valid: boolean; summary?: PackManifestSummary; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['manifest.json is empty or not a JSON object.'] };
  }
  const obj = raw as Record<string, unknown>;
  const formatVersion = Number(obj.format_version);
  if (!Number.isFinite(formatVersion) || formatVersion < 1) {
    errors.push('Missing or invalid format_version (expected 1 or 2).');
  }

  const header = obj.header as Record<string, unknown> | undefined;
  if (!header || typeof header !== 'object') {
    errors.push('Missing header block in manifest.json.');
  }
  const name = typeof header?.name === 'string' && header.name.trim() ? header.name.trim() : 'Unnamed Pack';
  const description =
    typeof header?.description === 'string' ? header.description.trim() : 'No description provided.';
  const uuid = typeof header?.uuid === 'string' ? header.uuid.trim() : '';
  if (!uuid) {
    errors.push('Header is missing a UUID identifier.');
  }

  const parseTuple = (val: unknown, fallback: [number, number, number]): [number, number, number] => {
    if (Array.isArray(val) && val.length >= 3) {
      return [
        Number(val[0]) || 0,
        Number(val[1]) || 0,
        Number(val[2]) || 0,
      ];
    }
    return fallback;
  };

  const version = parseTuple(header?.version, [1, 0, 0]);
  const minEngineVersion = parseTuple(header?.min_engine_version, [1, 20, 0]);

  const modulesRaw = Array.isArray(obj.modules) ? obj.modules : [];
  if (modulesRaw.length === 0) {
    errors.push('manifest.json contains no modules array entries.');
  }
  const moduleTypes = modulesRaw
    .map((m) => (m && typeof m === 'object' ? String((m as Record<string, unknown>).type || 'unknown') : 'unknown'))
    .filter(Boolean);

  const notes: string[] = [];
  let compatibility: CompatibilityLevel = 'supported';
  const minVerStr = minEngineVersion.join('.');

  if (errors.length > 0) {
    compatibility = 'restricted';
    notes.push(...errors);
  } else if (compareVersions(targetBedrockVersion, minVerStr) < 0) {
    compatibility = 'experimental';
    notes.push(`Targets engine ${minVerStr}, newer than selected Bedrock ${targetBedrockVersion}.`);
  } else {
    notes.push(`Valid Bedrock format v${formatVersion} manifest (${moduleTypes.join(', ')}).`);
  }

  if (formatVersion === 1) {
    notes.push('Uses legacy format_version 1; consider updating to format_version 2.');
    if (compatibility === 'supported') compatibility = 'experimental';
  }

  return {
    valid: errors.length === 0,
    errors,
    summary: {
      name,
      description,
      uuid: uuid || 'missing-uuid',
      version,
      minEngineVersion,
      formatVersion: Number.isFinite(formatVersion) ? formatVersion : 0,
      moduleTypes,
      fileCount: 0,
      totalBytes: 0,
      sampleFiles: [],
      compatibility,
      compatibilityNotes: notes,
    },
  };
}

export function duplicateProfile(source: ClientProfile, newName?: string): ClientProfile {
  const cloned: ClientProfile = JSON.parse(JSON.stringify(source));
  cloned.id = `profile-${generateUuid().slice(0, 8)}`;
  cloned.name = (newName?.trim() || `${source.name} Copy`).slice(0, 32);
  cloned.isBuiltIn = false;
  cloned.updatedAt = new Date().toISOString();
  return cloned;
}

export function renameProfile(
  profiles: ClientProfile[],
  profileId: string,
  newName: string
): ClientProfile[] {
  const cleaned = newName.trim().slice(0, 32);
  if (!cleaned) return profiles;
  return profiles.map((p) =>
    p.id === profileId ? { ...p, name: cleaned, updatedAt: new Date().toISOString() } : p
  );
}

export function deleteProfileSafe(
  profiles: ClientProfile[],
  activeProfileId: string,
  targetId: string
): { profiles: ClientProfile[]; activeProfileId: string; deleted: boolean } {
  if (profiles.length <= 1) {
    return { profiles, activeProfileId, deleted: false };
  }
  const nextProfiles = profiles.filter((p) => p.id !== targetId);
  if (nextProfiles.length === profiles.length) {
    return { profiles, activeProfileId, deleted: false };
  }
  const nextActive =
    activeProfileId === targetId ? nextProfiles[0].id : activeProfileId;
  return { profiles: nextProfiles, activeProfileId: nextActive, deleted: true };
}

export function serializeProfile(profile: ClientProfile): string {
  return JSON.stringify(
    {
      schema: 'prism-client-profile-v1',
      exportedAt: new Date().toISOString(),
      profile,
    },
    null,
    2
  );
}

export function parseImportedProfile(jsonText: string): {
  profile?: ClientProfile;
  error?: string;
} {
  try {
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const candidate = (
      parsed.schema === 'prism-client-profile-v1' && parsed.profile
        ? parsed.profile
        : parsed
    ) as Partial<ClientProfile>;

    if (!candidate || typeof candidate !== 'object' || !candidate.name || !Array.isArray(candidate.modules)) {
      return { error: 'Invalid PRISM profile file: missing name or modules list.' };
    }

    const safe: ClientProfile = {
      ...candidate,
      id: `profile-${generateUuid().slice(0, 8)}`,
      name: String(candidate.name).trim().slice(0, 32) || 'Imported Profile',
      description: String(candidate.description || 'Imported custom configuration.'),
      isBuiltIn: false,
      updatedAt: new Date().toISOString(),
    } as ClientProfile;

    return { profile: safe };
  } catch {
    return { error: 'Could not parse JSON. Select a valid PRISM profile export file.' };
  }
}

export function clampHudCoords(x: number, y: number, snap: boolean): { x: number; y: number } {
  let nx = Math.max(0, Math.min(92, x));
  let ny = Math.max(0, Math.min(88, y));
  if (snap) {
    nx = Math.round(nx / 2.5) * 2.5;
    ny = Math.round(ny / 2.5) * 2.5;
  }
  return {
    x: Math.round(nx * 10) / 10,
    y: Math.round(ny * 10) / 10,
  };
}
