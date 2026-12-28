import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMusicLaunchOption,
  buildFloatingControlsJson,
  buildShaderPipelineJson,
  DEFAULT_FLOATING_BUTTONS,
  DEFAULT_SHADER_PIPELINE,
  isArm64Compatible,
  resolveLoaderAdapters,
} from './loaderAdapters';

test('resolveLoaderAdapters reports native_required honestly when libprism_loader.so is absent', () => {
  const adapters = resolveLoaderAdapters({
    platform: 'android-native',
    androidSdk: 35,
    manufacturer: 'Google',
    officialMinecraftInstalled: true,
    officialMinecraftVersion: '1.21.60',
    userProfileCount: 1,
    hasCrossProfileTarget: false,
    oemCloneHint: null,
    isolationKind: 'official_only',
    deviceArm64: true,
    baseHasArm64Split: true,
    nativeLoaderPresent: false,
  });

  const host = adapters.find((a) => a.id === 'prism_native_arm64_host');
  assert.equal(host?.status, 'native_required');
  const packs = adapters.find((a) => a.id === 'prism_resource_pack_adapter');
  assert.equal(packs?.status, 'ready');

  const readyAdapters = resolveLoaderAdapters({
    platform: 'android-native',
    androidSdk: 35,
    manufacturer: 'Google',
    officialMinecraftInstalled: true,
    officialMinecraftVersion: '1.21.60',
    userProfileCount: 1,
    hasCrossProfileTarget: false,
    oemCloneHint: null,
    isolationKind: 'native_loader_ready',
    deviceArm64: true,
    baseHasArm64Split: true,
    nativeLoaderPresent: true,
  });
  assert.equal(
    readyAdapters.find((a) => a.id === 'prism_native_arm64_host')?.status,
    'ready'
  );
});

test('isArm64Compatible checks device ABI, install, and ARM64 split honestly', () => {
  assert.equal(
    isArm64Compatible({
      platform: 'android-native',
      androidSdk: 35,
      manufacturer: 'Google',
      officialMinecraftInstalled: true,
      officialMinecraftVersion: '1.21.60',
      userProfileCount: 1,
      hasCrossProfileTarget: false,
      oemCloneHint: null,
      isolationKind: 'official_only',
      deviceArm64: true,
      baseHasArm64Split: true,
      nativeLoaderPresent: false,
    }).ok,
    true
  );

  assert.equal(
    isArm64Compatible({
      platform: 'android-native',
      androidSdk: 35,
      manufacturer: 'Google',
      officialMinecraftInstalled: true,
      officialMinecraftVersion: '1.21.60',
      userProfileCount: 1,
      hasCrossProfileTarget: false,
      oemCloneHint: null,
      isolationKind: 'official_only',
      deviceArm64: true,
      baseHasArm64Split: false,
      nativeLoaderPresent: false,
    }).ok,
    false
  );
});

test('applyMusicLaunchOption adds or updates audio_music cleanly in options.txt', () => {
  const added = applyMusicLaunchOption('gfx_fov:70\n', true);
  assert.ok(added.includes('audio_music:0'));
  const toggled = applyMusicLaunchOption(added, false);
  assert.ok(toggled.includes('audio_music:1'));
  assert.equal((toggled.match(/audio_music/g) || []).length, 1);
});

test('shader pipeline and floating controls serialize valid JSON', () => {
  const shaderJson = JSON.parse(buildShaderPipelineJson(DEFAULT_SHADER_PIPELINE, '1.21.60'));
  assert.equal(shaderJson.features.dynamic_shadows, true);
  assert.equal(shaderJson.shadow_map_resolution, 1024);

  const floatJson = JSON.parse(buildFloatingControlsJson(DEFAULT_FLOATING_BUTTONS, 'Competitive'));
  assert.equal(floatJson.profile, 'Competitive');
  assert.equal(floatJson.buttons.length, 6);
});
