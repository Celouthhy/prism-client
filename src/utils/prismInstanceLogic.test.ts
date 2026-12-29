import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGlobalResourcePacksJson,
  buildMinecraftOptionsTxt,
  createBlankWorldRecord,
  duplicateWorldRecord,
  evaluateInstanceStatus,
  validateManagedFile,
} from './prismInstanceLogic';
import { createDefaultProfiles, createStarterPacks } from '../data/defaults';

test('evaluateInstanceStatus never labels official-only or web as isolated', () => {
  const webEval = evaluateInstanceStatus({
    platform: 'web',
    androidSdk: null,
    manufacturer: 'Browser',
    officialMinecraftInstalled: false,
    officialMinecraftVersion: null,
    userProfileCount: 1,
    hasCrossProfileTarget: false,
    oemCloneHint: null,
    isolationKind: 'web_companion',
  });
  assert.equal(webEval.isTrulyIsolated, false);
  assert.equal(webEval.canLaunchIsolated, false);

  const officialOnly = evaluateInstanceStatus({
    platform: 'android-native',
    androidSdk: 35,
    manufacturer: 'Google',
    officialMinecraftInstalled: true,
    officialMinecraftVersion: '1.21.60',
    userProfileCount: 1,
    hasCrossProfileTarget: false,
    oemCloneHint: null,
    isolationKind: 'official_only',
  });
  assert.equal(officialOnly.isTrulyIsolated, false);
  assert.equal(officialOnly.canLaunchIsolated, false);
  assert.equal(officialOnly.recommendedMethod, 'private_space');

  const workProfile = evaluateInstanceStatus({
    platform: 'android-native',
    androidSdk: 34,
    manufacturer: 'Samsung',
    officialMinecraftInstalled: true,
    officialMinecraftVersion: '1.21.60',
    userProfileCount: 2,
    hasCrossProfileTarget: true,
    oemCloneHint: 'Samsung Dual Messenger',
    isolationKind: 'work_profile_launchable',
  });
  assert.equal(workProfile.isTrulyIsolated, true);
  assert.equal(workProfile.canLaunchIsolated, true);

  const nativeReady = evaluateInstanceStatus({
    platform: 'android-native',
    androidSdk: 35,
    manufacturer: 'Google',
    officialMinecraftInstalled: true,
    officialMinecraftVersion: '1.21.60',
    deviceArm64: true,
    baseHasArm64Split: true,
    nativeLoaderPresent: true,
    userProfileCount: 1,
    hasCrossProfileTarget: false,
    oemCloneHint: null,
    isolationKind: 'native_loader_ready',
  });
  assert.equal(nativeReady.isTrulyIsolated, true);
  assert.equal(nativeReady.canLaunchIsolated, true);
  assert.equal(nativeReady.recommendedMethod, 'native_loader');

  const bundledNoBackend = evaluateInstanceStatus({
    platform: 'android-native',
    androidSdk: 35,
    manufacturer: 'OnePlus',
    officialMinecraftInstalled: true,
    officialMinecraftVersion: '1.21.60',
    deviceArm64: true,
    baseHasArm64Split: true,
    nativeLoaderPresent: true,
    nativeLoaderLoaded: true,
    nativeCameraStatus: 'NO_FOV_HOOK',
    nativeRuntimeCompatibility: 'NO_VERIFIED_BACKEND',
    userProfileCount: 1,
    hasCrossProfileTarget: false,
    oemCloneHint: null,
    isolationKind: 'official_only',
  });
  assert.equal(bundledNoBackend.isTrulyIsolated, false);
  assert.equal(bundledNoBackend.canLaunchIsolated, false);
});

test('buildMinecraftOptionsTxt and resource pack JSON reflect active profile', () => {
  const profile = createDefaultProfiles()[1]; // Performance preset
  const txt = buildMinecraftOptionsTxt(profile);
  assert.ok(txt.includes('gfx_viewdistance_chunks:6'));
  assert.ok(txt.includes('gfx_particles:2'));
  assert.ok(txt.includes('prism_profile_name:Performance'));

  const packsJson = buildGlobalResourcePacksJson(createStarterPacks());
  const parsed = JSON.parse(packsJson);
  assert.ok(Array.isArray(parsed));
  assert.equal(parsed.length, 2); // 2 queued starter packs
});

test('validateManagedFile catches invalid JSON and malformed options.txt lines', () => {
  assert.equal(validateManagedFile('json', '{"ok": true}').valid, true);
  assert.equal(validateManagedFile('json', '{broken').valid, false);
  assert.equal(validateManagedFile('ini', '# comment\ngfx_fov:70\nctrl_sensitivity2:0.5').valid, true);
  assert.equal(validateManagedFile('ini', 'bad_line_without_separator').valid, false);
});

test('world record creation validates input and duplication assigns independent ID', () => {
  const bad = createBlankWorldRecord('   ', 'survival', '', '1.21.60');
  assert.ok(bad.error);

  const ok = createBlankWorldRecord('Skyblock Test', 'survival', '12345', '1.21.60');
  assert.ok(ok.world);
  assert.equal(ok.world?.fileName, 'skyblock_test.mcworld');

  const copy = duplicateWorldRecord(ok.world!);
  assert.notEqual(copy.id, ok.world?.id);
  assert.equal(copy.source, 'duplicated');
  assert.ok(copy.name.includes('Copy'));
});
