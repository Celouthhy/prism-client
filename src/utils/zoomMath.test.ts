import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildZoomIpcPacket,
  clampWiZoomLevel,
  computeProjectiveZoomFov,
  computeProportionalSensitivity,
  stepSmoothFov,
} from './zoomMath';

test('clampWiZoomLevel enforces 2x to 50x bounds', () => {
  assert.equal(clampWiZoomLevel(0.5), 2.0);
  assert.equal(clampWiZoomLevel(12.34), 12.3);
  assert.equal(clampWiZoomLevel(120), 50.0);
  assert.equal(clampWiZoomLevel(Number.NaN), 4.0);
});

test('computeProjectiveZoomFov narrows FOV geometrically around center', () => {
  const f2 = computeProjectiveZoomFov(75, 2);
  const f10 = computeProjectiveZoomFov(75, 10);
  const f50 = computeProjectiveZoomFov(75, 50);
  assert.ok(f2 > 40 && f2 < 46, `expected ~42.9° at 2x, got ${f2}`);
  assert.ok(f10 > 8 && f10 < 10, `expected ~8.8° at 10x, got ${f10}`);
  assert.ok(f50 > 1.5 && f50 < 2.1, `expected ~1.76° at 50x, got ${f50}`);
  assert.ok(f2 > f10 && f10 > f50);
});

test('computeProportionalSensitivity reduces turn speed proportionally at higher zoom', () => {
  const s2 = computeProportionalSensitivity(1.0, 75, 2, 1.0);
  const s10 = computeProportionalSensitivity(1.0, 75, 10, 1.0);
  const s50 = computeProportionalSensitivity(1.0, 75, 50, 1.0);
  assert.ok(s2 > s10 && s10 > s50);
  assert.ok(s50 < 0.05 && s50 > 0.01);
  const halfScale = computeProportionalSensitivity(1.0, 75, 10, 0.5);
  assert.ok(Math.abs(halfScale - s10 * 0.5) < 0.002);
});

test('stepSmoothFov moves monotonically toward target and snaps cleanly', () => {
  const mid = stepSmoothFov(75, 10, 80, 180);
  assert.ok(mid < 75 && mid > 10);
  const settled = stepSmoothFov(75, 10, 1000, 180);
  assert.equal(settled, 10);
});

test('buildZoomIpcPacket generates honest inactive and active protocol payloads', () => {
  const active = buildZoomIpcPacket({
    active: true,
    zoomLevel: 25,
    transitionMs: 200,
    sensitivityScale: 0.75,
    holdMode: 'hold',
  });
  assert.equal(active.protocol, 'prism-zoom-ipc-v1');
  assert.equal(active.active, true);
  assert.equal(active.zoomLevel, 25);
  assert.ok(active.targetFov < 5);
  assert.ok(active.sensitivityMultiplier < 0.1);

  const inactive = buildZoomIpcPacket({
    active: false,
    zoomLevel: 25,
    transitionMs: 200,
    sensitivityScale: 0.75,
    holdMode: 'toggle',
  });
  assert.equal(inactive.targetFov, 75);
  assert.equal(inactive.sensitivityMultiplier, 1.0);
});
