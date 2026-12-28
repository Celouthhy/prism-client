import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultProfiles } from '../data/defaults';
import {
  buildBehaviorScriptJs,
  buildFlipbookOverrides,
  buildOptionsPatchFromProfile,
  computeLowFireShiftRatio,
  computeSlownessAmplifier,
  summarizeCompiledModules,
} from './moduleCompiler';

test('computeSlownessAmplifier maps zoom levels monotonically', () => {
  assert.equal(computeSlownessAmplifier(1.5), 1);
  assert.equal(computeSlownessAmplifier(2.5), 2);
  assert.equal(computeSlownessAmplifier(3.0), 4);
  assert.equal(computeSlownessAmplifier(4.2), 5);
  assert.equal(computeSlownessAmplifier(6.0), 6);
});

test('computeLowFireShiftRatio clamps within safe bounds', () => {
  assert.equal(computeLowFireShiftRatio(5), 0.15);
  assert.equal(computeLowFireShiftRatio(45), 0.45);
  assert.equal(computeLowFireShiftRatio(95), 0.75);
});

test('buildBehaviorScriptJs enables active Script API modules accurately', () => {
  const competitive = createDefaultProfiles()[0];
  const js = buildBehaviorScriptJs(competitive);
  assert.ok(js.includes('from "@minecraft/server"'));
  assert.ok(js.includes('"zoomEnabled": true'));
  assert.ok(js.includes('"compassEnabled": true'));
  assert.ok(js.includes('"cpsEnabled": true'));
  assert.ok(js.includes('"armorEnabled": true'));
  assert.ok(js.includes('"highlightEnabled": false'));
  assert.ok(js.includes('player.onScreenDisplay.setActionBar'));
});

test('summarizeCompiledModules lists only enabled modules with real runtime layers', () => {
  const perf = createDefaultProfiles()[1]; // Performance preset
  const entries = summarizeCompiledModules(perf);
  const ids = entries.map((e) => e.id);
  assert.ok(ids.includes('particle_reducer'));
  assert.ok(ids.includes('animation_reducer'));
  assert.ok(ids.includes('low_fire'));
  assert.ok(!ids.includes('entity_highlight'));
  assert.ok(entries.every((e) => e.layers.length > 0 && e.files.length > 0));
});

test('buildFlipbookOverrides and buildOptionsPatchFromProfile reflect settings', () => {
  const flips = buildFlipbookOverrides(true, true);
  assert.equal(flips.length, 3);
  const patch = buildOptionsPatchFromProfile(createDefaultProfiles()[1]);
  assert.ok(patch.includes('gfx_particles:2'));
  assert.ok(patch.includes('gfx_viewdistance_chunks:6'));
});
