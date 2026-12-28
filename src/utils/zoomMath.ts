export const MIN_ZOOM_LEVEL = 2.0;
export const MAX_ZOOM_LEVEL = 50.0;
export const DEFAULT_BASE_FOV = 75;

export interface ZoomRuntimePacket {
  protocol: 'prism-zoom-ipc-v1';
  active: boolean;
  zoomLevel: number;
  baseFov: number;
  targetFov: number;
  transitionMs: number;
  sensitivityMultiplier: number;
  holdMode: 'hold' | 'toggle';
  timestampMs: number;
}

export function clampWiZoomLevel(value: number): number {
  if (!Number.isFinite(value)) return 4.0;
  return Math.round(Math.max(MIN_ZOOM_LEVEL, Math.min(MAX_ZOOM_LEVEL, value)) * 10) / 10;
}

/**
 * Exact pinhole-camera vertical FOV calculation:
 * fov_zoom = 2 * atan(tan(fov_base / 2) / zoomLevel)
 * Preserves angular perspective cleanly around the exact center crosshair.
 */
export function computeProjectiveZoomFov(baseFov: number, zoomLevel: number): number {
  const safeBase = Math.max(30, Math.min(110, Number.isFinite(baseFov) ? baseFov : DEFAULT_BASE_FOV));
  const clampedZoom = clampWiZoomLevel(zoomLevel);
  const halfRad = ((safeBase / 2) * Math.PI) / 180;
  const zoomedHalfRad = Math.atan(Math.tan(halfRad) / clampedZoom);
  const deg = (zoomedHalfRad * 2 * 180) / Math.PI;
  return Math.round(deg * 100) / 100;
}

/**
 * Proportional sensitivity reduction matching WI Zoom feel:
 * scales turning speed directly by the ratio of zoomed FOV to base FOV.
 */
export function computeProportionalSensitivity(
  baseSensitivity: number,
  baseFov: number,
  zoomLevel: number,
  userZoomScale: number
): number {
  const safeBase = Math.max(0.05, Math.min(2.0, baseSensitivity));
  const safeScale = Math.max(0.1, Math.min(1.5, userZoomScale));
  const zoomedFov = computeProjectiveZoomFov(baseFov, zoomLevel);
  const ratio = zoomedFov / Math.max(30, Math.min(110, baseFov));
  return Math.round(safeBase * safeScale * ratio * 1000) / 1000;
}

/**
 * Smooth exponential damping step toward target FOV for frame-rate independent transitions.
 */
export function stepSmoothFov(
  currentFov: number,
  targetFov: number,
  deltaMs: number,
  transitionMs: number
): number {
  if (transitionMs <= 0 || deltaMs >= transitionMs * 3) return targetFov;
  const safeDt = Math.max(0, deltaMs);
  const alpha = 1 - Math.exp((-safeDt * 4.5) / Math.max(40, transitionMs));
  const next = currentFov + (targetFov - currentFov) * alpha;
  return Math.abs(next - targetFov) < 0.02 ? targetFov : Math.round(next * 100) / 100;
}

export function buildZoomIpcPacket(opts: {
  active: boolean;
  zoomLevel: number;
  baseFov?: number;
  transitionMs: number;
  sensitivityScale: number;
  holdMode: 'hold' | 'toggle';
}): ZoomRuntimePacket {
  const baseFov = opts.baseFov ?? DEFAULT_BASE_FOV;
  const zoomLevel = clampWiZoomLevel(opts.zoomLevel);
  const targetFov = opts.active ? computeProjectiveZoomFov(baseFov, zoomLevel) : baseFov;
  const sensitivityMultiplier = opts.active
    ? computeProportionalSensitivity(1.0, baseFov, zoomLevel, opts.sensitivityScale)
    : 1.0;

  return {
    protocol: 'prism-zoom-ipc-v1',
    active: opts.active,
    zoomLevel,
    baseFov,
    targetFov,
    transitionMs: Math.max(60, Math.min(600, Math.round(opts.transitionMs))),
    sensitivityMultiplier,
    holdMode: opts.holdMode,
    timestampMs: Date.now(),
  };
}
