import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyVisualPreset,
  clampHudCoords,
  clampZoomLevel,
  compareVersions,
  computeZoomFov,
  deleteProfileSafe,
  duplicateProfile,
  evaluateCompatibility,
  formatBytes,
  getVisualFilterCss,
  parseImportedProfile,
  parsePackExtension,
  renameProfile,
  serializeProfile,
  validateManifest,
} from './prismLogic';
import type { ClientProfile, VisualConfig } from '../types/prism';

const baseVisuals: VisualConfig = {
  preset: 'natural',
  saturation: 100,
  contrast: 100,
  brightness: 100,
  temperature: 0,
  bloomGlow: 0,
  fogReduction: false,
  vibrantPackEnabled: true,
};

const sampleProfile: ClientProfile = {
  id: 'profile-1',
  name: 'Competitive',
  description: 'Fast PvP layout',
  isBuiltIn: true,
  updatedAt: '2026-01-01T00:00:00.000Z',
  modules: [],
  visuals: baseVisuals,
  zoom: {
    enabled: true,
    zoomLevel: 3,
    transitionMs: 180,
    sensitivityScale: 0.5,
    holdMode: 'hold',
    showMobileButton: true,
    buttonCorner: 'bottom-right',
  },
  entityHighlight: {
    enabled: false,
    allowInMultiplayer: false,
    intensity: 60,
    hostileColor: '#ff4d6d',
    passiveColor: '#00d4ff',
    itemColor: '#facc15',
    showHostile: true,
    showPassive: false,
    showItems: true,
  },
  crosshair: {
    style: 'classic',
    color: '#00d4ff',
    size: 16,
    thickness: 2,
    gap: 3,
    opacity: 90,
    centerDot: true,
  },
  performance: {
    preset: 'balanced',
    reduceParticles: false,
    reduceAnimations: false,
    simplifyWater: false,
    disableWeatherOverlay: false,
    chunkDistanceTarget: 10,
    entityShadowReduction: false,
  },
  hudElements: [],
  selectedPackIds: [],
};

test('version comparison handles multi-segment Bedrock versions', () => {
  assert.equal(compareVersions('1.21.60', '1.21.50'), 1);
  assert.equal(compareVersions('1.20.80', '1.21.0'), -1);
  assert.equal(compareVersions('1.21.60', '1.21.60'), 0);
});

test('evaluateCompatibility enforces restricted, experimental, and supported states', () => {
  assert.equal(evaluateCompatibility('1.21.60', '1.20.0', 'restricted').level, 'restricted');
  assert.equal(evaluateCompatibility('1.20.10', '1.21.20', 'supported').level, 'experimental');
  assert.equal(evaluateCompatibility('1.21.60', '1.20.0', 'supported').level, 'supported');
  assert.equal(evaluateCompatibility('1.21.60', '1.20.0', 'experimental').level, 'experimental');
});

test('visual presets and CSS filter generation clamp bounds correctly', () => {
  const ultra = applyVisualPreset(baseVisuals, 'ultra_color');
  assert.equal(ultra.preset, 'ultra_color');
  assert.equal(ultra.saturation, 158);
  const css = getVisualFilterCss({ ...ultra, saturation: 999, brightness: 10 });
  assert.ok(css.includes('saturate(180%)'));
  assert.ok(css.includes('brightness(70%)'));
});

test('zoom math clamps level and computes proportional FOV', () => {
  assert.equal(clampZoomLevel(0.2), 2.0);
  assert.equal(clampZoomLevel(80), 50.0);
  const f3 = computeZoomFov(75, 3);
  assert.ok(f3 > 28 && f3 < 30.5, `expected ~29.2° projective FOV at 3x, got ${f3}`);
});

test('formatBytes renders B, KB, and MB cleanly', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(1024 * 1024 * 2.5), '2.50 MB');
});

test('parsePackExtension recognizes mcpack, mcaddon, and zip only', () => {
  assert.equal(parsePackExtension('prism_vibrant.mcpack'), 'mcpack');
  assert.equal(parsePackExtension('entity_outline.MCADDON'), 'mcaddon');
  assert.equal(parsePackExtension('custom.zip'), 'mcpack');
  assert.equal(parsePackExtension('malware.exe'), null);
});

test('validateManifest detects valid and invalid Bedrock manifests', () => {
  const validResult = validateManifest(
    {
      format_version: 2,
      header: {
        name: 'Prism Vibrant Pack',
        description: 'Enhanced palette',
        uuid: '12345678-1234-4123-8123-1234567890ab',
        version: [1, 2, 0],
        min_engine_version: [1, 21, 0],
      },
      modules: [
        {
          type: 'resources',
          uuid: '87654321-4321-4321-8321-0987654321ba',
          version: [1, 2, 0],
        },
      ],
    },
    '1.21.60'
  );
  assert.equal(validResult.valid, true);
  assert.equal(validResult.summary?.compatibility, 'supported');
  assert.equal(validResult.summary?.name, 'Prism Vibrant Pack');

  const invalidResult = validateManifest({ format_version: 2, header: { name: 'Broken' } });
  assert.equal(invalidResult.valid, false);
  assert.ok(invalidResult.errors.length >= 2);
});

test('profile duplicate, rename, delete, serialize, and import round-trip safely', () => {
  const copy = duplicateProfile(sampleProfile, 'Arena Test');
  assert.notEqual(copy.id, sampleProfile.id);
  assert.equal(copy.isBuiltIn, false);
  assert.equal(copy.name, 'Arena Test');

  const renamed = renameProfile([sampleProfile, copy], copy.id, 'Arena v2');
  assert.equal(renamed[1].name, 'Arena v2');

  const deleted = deleteProfileSafe(renamed, copy.id, copy.id);
  assert.equal(deleted.deleted, true);
  assert.equal(deleted.activeProfileId, sampleProfile.id);
  assert.equal(deleted.profiles.length, 1);

  const blockedDelete = deleteProfileSafe(deleted.profiles, sampleProfile.id, sampleProfile.id);
  assert.equal(blockedDelete.deleted, false);

  const exported = serializeProfile(sampleProfile);
  const imported = parseImportedProfile(exported);
  assert.ok(imported.profile);
  assert.equal(imported.profile?.name, 'Competitive');
  assert.notEqual(imported.profile?.id, sampleProfile.id);

  const badImport = parseImportedProfile('{not json');
  assert.ok(badImport.error);
});

test('clampHudCoords enforces viewport bounds and optional grid snapping', () => {
  assert.deepEqual(clampHudCoords(-10, 120, false), { x: 0, y: 88 });
  assert.deepEqual(clampHudCoords(11.1, 24.4, true), { x: 10, y: 25 });
});
