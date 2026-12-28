import JSZip from 'jszip';
import type {
  CrosshairConfig,
  EntityHighlightConfig,
  PackManifestSummary,
  PerformanceConfig,
  StagedPack,
  VisualConfig,
  ZoomConfig,
} from '../types/prism';
import { generateUuid, parsePackExtension, validateManifest } from './prismLogic';

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not encode PNG texture.'));
    }, 'image/png');
  });
}

async function generatePackIconPng(accentHex: string, subtitle: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  const bg = ctx.createLinearGradient(0, 0, 256, 256);
  bg.addColorStop(0, '#080A0F');
  bg.addColorStop(1, '#121826');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 228, 228);

  // Geometric prism triangle
  const triGrad = ctx.createLinearGradient(72, 60, 184, 178);
  triGrad.addColorStop(0, accentHex);
  triGrad.addColorStop(1, '#6366F1');
  ctx.beginPath();
  ctx.moveTo(128, 52);
  ctx.lineTo(192, 166);
  ctx.lineTo(64, 166);
  ctx.closePath();
  ctx.fillStyle = triGrad;
  ctx.globalAlpha = 0.25;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 6;
  ctx.strokeStyle = triGrad;
  ctx.stroke();

  // Inner crystal facet
  ctx.beginPath();
  ctx.moveTo(128, 86);
  ctx.lineTo(162, 152);
  ctx.lineTo(94, 152);
  ctx.closePath();
  ctx.strokeStyle = '#FFFFFF';
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#EAF0F7';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PRISM', 128, 206);

  ctx.fillStyle = accentHex;
  ctx.font = '600 13px monospace';
  ctx.fillText(subtitle.toUpperCase(), 128, 228);

  return canvasToBlob(canvas);
}

async function generateCrosshairPng(crosshair: CrosshairConfig): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  ctx.clearRect(0, 0, 256, 256);
  ctx.save();
  ctx.translate(128, 128);
  ctx.globalAlpha = Math.max(0.2, Math.min(1, crosshair.opacity / 100));
  ctx.fillStyle = crosshair.color;
  ctx.strokeStyle = crosshair.color;

  const scale = 3.2;
  const len = Math.max(4, (crosshair.size / 2) * scale);
  const thick = Math.max(2, crosshair.thickness * scale * 0.7);
  const gap = crosshair.gap * scale * 0.75;

  if (crosshair.style === 'classic') {
    ctx.fillRect(-thick / 2, -(gap + len), thick, len);
    ctx.fillRect(-thick / 2, gap, thick, len);
    ctx.fillRect(-(gap + len), -thick / 2, len, thick);
    ctx.fillRect(gap, -thick / 2, len, thick);
  } else if (crosshair.style === 'dot') {
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, thick * 1.4), 0, Math.PI * 2);
    ctx.fill();
  } else if (crosshair.style === 'ring') {
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(10, gap + len * 0.65), 0, Math.PI * 2);
    ctx.stroke();
  } else if (crosshair.style === 'brackets') {
    const r = Math.max(16, gap + len);
    const arm = len * 0.6;
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(-r + arm, -r);
    ctx.lineTo(-r, -r);
    ctx.lineTo(-r, r);
    ctx.lineTo(-r + arm, r);
    ctx.moveTo(r - arm, -r);
    ctx.lineTo(r, -r);
    ctx.lineTo(r, r);
    ctx.lineTo(r - arm, r);
    ctx.stroke();
  } else {
    // prism diamond
    const r = Math.max(14, gap + len * 0.75);
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r, 0);
    ctx.closePath();
    ctx.stroke();
  }

  if (crosshair.centerDot && crosshair.style !== 'dot') {
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2.5, thick * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  return canvasToBlob(canvas);
}

function makeManifest(name: string, description: string, minEngine: [number, number, number] = [1, 20, 0]) {
  return {
    format_version: 2,
    header: {
      name,
      description,
      uuid: generateUuid(),
      version: [1, 2, 0],
      min_engine_version: minEngine,
    },
    modules: [
      {
        type: 'resources',
        uuid: generateUuid(),
        version: [1, 2, 0],
      },
    ],
    metadata: {
      authors: ['PRISM CLIENT'],
      product_type: 'addon',
    },
  };
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function buildVisualMcpack(
  visuals: VisualConfig,
  zoom?: ZoomConfig,
  targetVersion = '1.21.60'
): Promise<{ blob: Blob; fileName: string }> {
  const zip = new JSZip();
  const minParts = targetVersion.split('.').map((n) => parseInt(n, 10) || 0);
  const minEngine: [number, number, number] = [
    minParts[0] || 1,
    minParts[1] || 21,
    minParts[2] || 0,
  ];
  const presetLabel = visuals.preset.replace('_', ' ').toUpperCase();
  const manifest = makeManifest(
    `PRISM Visuals — ${presetLabel}`,
    `Generated color grading (${visuals.saturation}% sat, ${visuals.contrast}% contrast) & atmospheric fog pack.`,
    minEngine
  );

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('pack_icon.png', await generatePackIconPng('#00D4FF', visuals.preset));

  const fogStart = visuals.fogReduction ? 0.86 : 0.62;
  const fogEnd = visuals.fogReduction ? 1.0 : 0.96;
  zip.file(
    'fogs/prism_atmosphere.json',
    JSON.stringify(
      {
        format_version: '1.16.100',
        'minecraft:fog_settings': {
          description: { identifier: 'prism:atmosphere_default' },
          distance: {
            air: {
              fog_start: fogStart,
              fog_end: fogEnd,
              fog_color: visuals.temperature > 6 ? '#E8C9A2' : visuals.temperature < -4 ? '#86C8F2' : '#B8D8F8',
              render_distance_type: 'render',
            },
            water: {
              fog_start: 0.5,
              fog_end: 28,
              fog_color: '#1E88B5',
              render_distance_type: 'fixed',
            },
          },
        },
      },
      null,
      2
    )
  );

  zip.file(
    'lighting/prism_color_grading.json',
    JSON.stringify(
      {
        format_version: '1.21.40',
        prism_meta: {
          preset: visuals.preset,
          saturation_factor: Number((visuals.saturation / 100).toFixed(2)),
          contrast_factor: Number((visuals.contrast / 100).toFixed(2)),
          brightness_factor: Number((visuals.brightness / 100).toFixed(2)),
          temperature_offset: visuals.temperature,
          bloom_strength: Number((visuals.bloomGlow / 100).toFixed(2)),
          zoom_reference: zoom ? { level: zoom.zoomLevel, transition_ms: zoom.transitionMs } : null,
        },
      },
      null,
      2
    )
  );

  zip.file(
    'README_SAFE_INSTALL.txt',
    [
      'PRISM CLIENT — Safe Installation Guide',
      '======================================',
      '1. Never replace or delete existing Minecraft worlds.',
      '2. Tap/open this .mcpack on Android with Minecraft Bedrock Edition.',
      '3. Activate it under Global Resources OR on a COPY of a test world first.',
      '4. Note: Vibrant Visuals / Deferred lighting depends on device GPU & Bedrock version.',
      '',
      `Exported preset: ${presetLabel}`,
      `Saturation: ${visuals.saturation}% | Contrast: ${visuals.contrast}% | Brightness: ${visuals.brightness}%`,
      `Fog Reduction: ${visuals.fogReduction ? 'Enabled' : 'Disabled'}`,
    ].join('\n')
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  return { blob, fileName: `prism_visuals_${visuals.preset}.mcpack` };
}

export async function buildPerformanceMcpack(
  perf: PerformanceConfig
): Promise<{ blob: Blob; fileName: string }> {
  const zip = new JSZip();
  const manifest = makeManifest(
    `PRISM Lite Performance (${perf.preset.replace('_', ' ')})`,
    'Low-overhead Bedrock resource profile with optional particle, animation, and shadow reduction.',
    [1, 20, 0]
  );

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('pack_icon.png', await generatePackIconPng('#10B981', 'PERFORMANCE'));

  zip.file(
    'prism_performance_config.json',
    JSON.stringify(
      {
        preset: perf.preset,
        reduce_particles: perf.reduceParticles,
        reduce_animations: perf.reduceAnimations,
        simplify_water: perf.simplifyWater,
        disable_weather_overlay: perf.disableWeatherOverlay,
        recommended_chunk_distance: perf.chunkDistanceTarget,
        entity_shadow_reduction: perf.entityShadowReduction,
      },
      null,
      2
    )
  );

  if (perf.reduceAnimations) {
    zip.file(
      'textures/flipbook_textures.json',
      JSON.stringify([], null, 2)
    );
  }

  zip.file(
    'README_SAFE_INSTALL.txt',
    [
      'PRISM CLIENT — Performance Pack',
      '===============================',
      'Applies only documented resource pack overrides (particles, flipbook animations, config notes).',
      'Does NOT modify Minecraft memory, APK files, or background Android apps.',
      `Recommended in-game Render Distance: ${perf.chunkDistanceTarget} chunks.`,
    ].join('\n')
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  return { blob, fileName: `prism_performance_${perf.preset}.mcpack` };
}

export async function buildCrosshairMcpack(
  crosshair: CrosshairConfig
): Promise<{ blob: Blob; fileName: string }> {
  const zip = new JSZip();
  const manifest = makeManifest(
    `PRISM Crosshair — ${crosshair.style.toUpperCase()}`,
    `Custom ${crosshair.size}px ${crosshair.style} reticle generated by PRISM CLIENT.`,
    [1, 20, 0]
  );
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('pack_icon.png', await generatePackIconPng(crosshair.color, crosshair.style));
  zip.file('textures/ui/prism_crosshair.png', await generateCrosshairPng(crosshair));
  zip.file(
    'README_SAFE_INSTALL.txt',
    'Open in Minecraft Bedrock and enable in Global Resources. Original game files remain untouched.'
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  return { blob, fileName: `prism_crosshair_${crosshair.style}.mcpack` };
}

export async function buildEntityHighlightMcpack(
  highlight: EntityHighlightConfig
): Promise<{ blob: Blob; fileName: string }> {
  const zip = new JSZip();
  const manifest = makeManifest(
    'PRISM Entity Highlight (Private Worlds)',
    'Visual outline colors for authorized private worlds and cooperative testing only.',
    [1, 20, 80]
  );
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('pack_icon.png', await generatePackIconPng(highlight.hostileColor, 'PRIVATE ESP'));
  zip.file(
    'render_controllers/prism_highlight_config.json',
    JSON.stringify(
      {
        private_worlds_only: !highlight.allowInMultiplayer,
        intensity_percent: highlight.intensity,
        categories: {
          hostile: { enabled: highlight.showHostile, color: highlight.hostileColor },
          passive: { enabled: highlight.showPassive, color: highlight.passiveColor },
          items: { enabled: highlight.showItems, color: highlight.itemColor },
        },
        policy: 'No memory reading, packet tampering, or hidden-player tracking.',
      },
      null,
      2
    )
  );
  zip.file(
    'README_SAFE_INSTALL.txt',
    'Intended strictly for single-player or explicitly authorized private worlds.'
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  return { blob, fileName: 'prism_entity_highlight_private.mcpack' };
}

export async function inspectUploadedPack(
  file: File,
  targetBedrockVersion: string
): Promise<{ pack?: StagedPack; error?: string }> {
  const ext = parsePackExtension(file.name);
  if (!ext) {
    return { error: 'Unsupported file type. Select a .mcpack, .mcaddon, or .zip archive.' };
  }

  try {
    const zip = await JSZip.loadAsync(file);
    const entries = Object.values(zip.files).filter((f) => !f.dir);
    if (entries.length === 0) {
      return { error: 'The selected archive is empty.' };
    }

    // Find manifest.json at root or one folder deep
    const manifestEntry =
      entries.find((e) => e.name.toLowerCase() === 'manifest.json') ||
      entries
        .filter((e) => e.name.toLowerCase().endsWith('/manifest.json'))
        .sort((a, b) => a.name.split('/').length - b.name.split('/').length)[0];

    let summary: PackManifestSummary | undefined;
    if (manifestEntry) {
      const text = await manifestEntry.async('text');
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(text);
      } catch {
        return { error: 'Found manifest.json, but it contains invalid JSON syntax.' };
      }
      const validated = validateManifest(parsed, targetBedrockVersion);
      if (validated.summary) {
        summary = {
          ...validated.summary,
          fileCount: entries.length,
          totalBytes: file.size,
          sampleFiles: entries.slice(0, 14).map((e) => e.name),
        };
      }
    } else {
      summary = {
        name: file.name.replace(/\.(mcpack|mcaddon|zip)$/i, ''),
        description: 'No manifest.json detected at root level.',
        uuid: 'missing-manifest',
        version: [1, 0, 0],
        minEngineVersion: [1, 20, 0],
        formatVersion: 0,
        moduleTypes: ['unknown'],
        fileCount: entries.length,
        totalBytes: file.size,
        sampleFiles: entries.slice(0, 14).map((e) => e.name),
        compatibility: 'restricted',
        compatibilityNotes: ['Archive does not contain a valid Bedrock manifest.json file.'],
      };
    }

    // Optional pack icon extraction
    const iconEntry = entries.find((e) => e.name.toLowerCase().endsWith('pack_icon.png'));
    if (iconEntry && summary) {
      const b64 = await iconEntry.async('base64');
      summary.iconDataUrl = `data:image/png;base64,${b64}`;
    }

    const pack: StagedPack = {
      id: `pack-${generateUuid().slice(0, 8)}`,
      name: summary?.name || file.name,
      fileName: file.name,
      extension: ext,
      source: 'imported',
      category: ext === 'mcaddon' ? 'addon' : 'utility',
      description: summary?.description || 'Imported Bedrock pack.',
      version: summary ? summary.version.join('.') : '1.0.0',
      minBedrockVersion: summary ? summary.minEngineVersion.join('.') : '1.20.0',
      sizeBytes: file.size,
      createdAt: new Date().toISOString(),
      enabledInWorkspace: false,
      compatibility: summary?.compatibility || 'experimental',
      manifest: summary,
    };

    return { pack };
  } catch {
    return { error: 'Could not read archive. Ensure the file is a valid ZIP-based .mcpack or .mcaddon.' };
  }
}
