export interface DeviceDiagnostics {
  platformLabel: string;
  isAndroid: boolean;
  cpuCores: number | null;
  memoryGb: number | null;
  screenResolution: string;
  pixelRatio: number;
  webglRenderer: string | null;
  recommendedBedrockTier: 'High' | 'Balanced' | 'Lite';
  recommendedChunks: number;
  online: boolean;
  reducedMotionPreferred: boolean;
}

export function detectDeviceDiagnostics(): DeviceDiagnostics {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isAndroid = /android/i.test(ua);
  const isIos = /iphone|ipad|ipod/i.test(ua);
  const isWindows = /windows/i.test(ua);
  const isMac = /macintosh|mac os x/i.test(ua);
  const platformLabel = isAndroid
    ? 'Android Mobile'
    : isIos
      ? 'iOS / iPadOS'
      : isWindows
        ? 'Windows Desktop'
        : isMac
          ? 'macOS Desktop'
          : 'Web Browser';

  const cpuCores =
    typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
      ? navigator.hardwareConcurrency
      : null;

  const navMem =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
      : undefined;
  const memoryGb = typeof navMem === 'number' ? navMem : null;

  const screenResolution =
    typeof window !== 'undefined' && window.screen
      ? `${window.screen.width} × ${window.screen.height}`
      : 'Unknown';

  const pixelRatio = typeof window !== 'undefined' ? Number((window.devicePixelRatio || 1).toFixed(2)) : 1;

  let webglRenderer: string | null = null;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (gl && 'getExtension' in gl) {
      const dbg = (gl as WebGLRenderingContext).getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        webglRenderer = String(
          (gl as WebGLRenderingContext).getParameter(dbg.UNMASKED_RENDERER_WEBGL) || ''
        ).slice(0, 80);
      }
    }
  } catch {
    webglRenderer = null;
  }

  let recommendedBedrockTier: 'High' | 'Balanced' | 'Lite' = 'Balanced';
  let recommendedChunks = 10;
  if ((memoryGb !== null && memoryGb <= 3) || (cpuCores !== null && cpuCores <= 4)) {
    recommendedBedrockTier = 'Lite';
    recommendedChunks = 6;
  } else if ((memoryGb !== null && memoryGb >= 8) || (cpuCores !== null && cpuCores >= 8)) {
    recommendedBedrockTier = 'High';
    recommendedChunks = 14;
  }

  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
  const reducedMotionPreferred =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return {
    platformLabel,
    isAndroid,
    cpuCores,
    memoryGb,
    screenResolution,
    pixelRatio,
    webglRenderer,
    recommendedBedrockTier,
    recommendedChunks,
    online,
    reducedMotionPreferred,
  };
}
