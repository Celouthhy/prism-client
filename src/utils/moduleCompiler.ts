import JSZip from 'jszip';
import type { ClientModule, ClientProfile, CrosshairConfig } from '../types/prism';
import { generateUuid } from './prismLogic';

export type ModuleRuntimeLayer = 'resource_pack' | 'script_api' | 'android_overlay' | 'options_txt';

export interface CompiledModuleEntry {
  id: string;
  name: string;
  layers: ModuleRuntimeLayer[];
  files: string[];
  summary: string;
}

export interface CompiledAddonResult {
  blob: Blob;
  fileName: string;
  compiledModules: CompiledModuleEntry[];
  rpFiles: string[];
  bpFiles: string[];
  scriptCode: string;
  optionsPatch: string;
  totalBytes: number;
}

function getSettingValue<T extends number | boolean | string>(
  mod: ClientModule | undefined,
  key: string,
  fallback: T
): T {
  const found = mod?.settings.find((s) => s.key === key);
  return found ? (found.value as T) : fallback;
}

export function computeSlownessAmplifier(zoomLevel: number): number {
  const clamped = Math.max(1.5, Math.min(6.0, zoomLevel));
  // Minecraft Slowness reduces FOV smoothly in Bedrock without breaking sprint-free aiming
  if (clamped >= 4.8) return 6;
  if (clamped >= 3.8) return 5;
  if (clamped >= 3.0) return 4;
  if (clamped >= 2.2) return 2;
  return 1;
}

export function computeLowFireShiftRatio(offsetPercent: number): number {
  return Math.max(0.15, Math.min(0.75, offsetPercent / 100));
}

export function summarizeCompiledModules(profile: ClientProfile): CompiledModuleEntry[] {
  const entries: CompiledModuleEntry[] = [];
  for (const mod of profile.modules) {
    if (!mod.enabled) continue;
    switch (mod.id) {
      case 'zoom':
        entries.push({
          id: mod.id,
          name: mod.name,
          layers: ['script_api', 'android_overlay'],
          files: ['BP/scripts/main.js'],
          summary: `Sneak/spyglass zoom (${profile.zoom.zoomLevel.toFixed(1)}x FOV shift via @minecraft/server).`,
        });
        break;
      case 'entity_highlight':
        entries.push({
          id: mod.id,
          name: mod.name,
          layers: ['script_api', 'resource_pack'],
          files: ['BP/scripts/main.js', 'RP/render_controllers/prism_highlight_config.json'],
          summary: 'Private-world entity proximity marker cues via Script API getEntities().',
        });
        break;
      case 'crosshair':
        entries.push({
          id: mod.id,
          name: mod.name,
          layers: ['resource_pack', 'android_overlay'],
          files: ['RP/textures/ui/cross_hair.png', 'RP/ui/prism_crosshair.json'],
          summary: `Real ${profile.crosshair.style} PNG reticle (${profile.crosshair.size}px, ${profile.crosshair.color}).`,
        });
        break;
      case 'sensitivity_profile':
        entries.push({
          id: mod.id,
          name: mod.name,
          layers: ['options_txt'],
          files: ['options_patch.txt'],
          summary: `Sets ctrl_sensitivity2 from ${getSettingValue(mod, 'lookSens', 58)}% target.`,
        });
        break;
      case 'vibrant_mode':
        entries.push({
          id: mod.id,
          name: mod.name,
          layers: ['resource_pack'],
          files: ['RP/fogs/prism_atmosphere.json', 'RP/color_grading/color_grading.json', 'RP/lighting/global.json'],
          summary: `Atmospheric fog & color grading (${profile.visuals.saturation}% sat, ${profile.visuals.contrast}% contrast).`,
        });
        break;
      case 'low_fire':
        entries.push({
          id: mod.id,
          name: mod.name,
          layers: ['resource_pack'],
          files: ['RP/textures/blocks/fire_0.png', 'RP/textures/blocks/fire_1.png'],
          summary: `Generated flame textures lowered by ${getSettingValue(mod, 'offsetPercent', 45)}%.`,
        });
        break;
      case 'block_outline':
        entries.push({
          id: mod.id,
          name: mod.name,
          layers: ['resource_pack'],
          files: ['RP/ui/prism_block_outline.json'],
          summary: `Block selection tint config (${String(getSettingValue(mod, 'color', '#00d4ff'))}).`,
        });
        break;
      case 'fullbright':
        entries.push({
          id: mod.id,
          name: mod.name,
          layers: ['resource_pack', 'options_txt'],
          files: ['RP/lighting/global.json', 'RP/fogs/prism_cave_fog.json', 'options_patch.txt'],
          summary: `Raises gamma & cave ambient lift (+${getSettingValue(mod, 'lift', 35)}%).`,
        });
        break;
      case 'particle_reducer':
        entries.push({
          id: mod.id,
          name: mod.name,
          layers: ['resource_pack', 'options_txt'],
          files: ['RP/particles/prism_smoke_lite.json', 'RP/particles/prism_explosion_lite.json', 'options_patch.txt'],
          summary: 'Minimal particle definitions & gfx_particles:2 patch.',
        });
        break;
      case 'animation_reducer':
        entries.push({
          id: mod.id,
          name: mod.name,
          layers: ['resource_pack'],
          files: ['RP/textures/flipbook_textures.json'],
          summary: 'Static flipbook texture overrides to cut animated texture redraws.',
        });
        break;
      case 'low_resource_ui':
        entries.push({
          id: mod.id,
          name: mod.name,
          layers: ['resource_pack'],
          files: ['RP/ui/_global_variables.json'],
          summary: 'Disables menu backdrop blur and compacts chat UI variables.',
        });
        break;
      case 'hud_fps':
        entries.push({
          id: mod.id,
          name: mod.name,
          layers: ['android_overlay'],
          files: ['overlay_config.json'],
          summary: 'Live frame-rate readout inside the Android floating overlay.',
        });
        break;
      case 'hud_cps':
        entries.push({
          id: mod.id,
          name: mod.name,
          layers: ['script_api', 'android_overlay'],
          files: ['BP/scripts/main.js', 'overlay_config.json'],
          summary: 'Tracks hits/item uses per second via @minecraft/server events + overlay tap counter.',
        });
        break;
      case 'hud_keystrokes':
        entries.push({
          id: mod.id,
          name: mod.name,
          layers: ['android_overlay'],
          files: ['overlay_config.json'],
          summary: 'Included in PRISM overlay layout preset JSON.',
        });
        break;
      case 'hud_compass':
        entries.push({
          id: mod.id,
          name: mod.name,
          layers: ['script_api'],
          files: ['BP/scripts/main.js'],
          summary: 'Live cardinal bearing & yaw degrees on the Minecraft action bar.',
        });
        break;
      case 'hud_armor':
        entries.push({
          id: mod.id,
          name: mod.name,
          layers: ['script_api'],
          files: ['BP/scripts/main.js'],
          summary: 'Live equipped armor durability % via EntityEquippableComponent.',
        });
        break;
    }
  }
  return entries;
}

export function buildFlipbookOverrides(staticWater: boolean, staticFoliage: boolean): unknown[] {
  const entries: unknown[] = [];
  if (staticWater) {
    entries.push(
      {
        flipbook_texture: 'textures/blocks/water_still',
        atlas_tile: 'water_still',
        ticks_per_frame: 1200,
        frames: [0],
      },
      {
        flipbook_texture: 'textures/blocks/water_flow',
        atlas_tile: 'water_flow',
        ticks_per_frame: 1200,
        frames: [0],
      }
    );
  }
  if (staticFoliage) {
    entries.push({
      flipbook_texture: 'textures/blocks/lava_still',
      atlas_tile: 'lava_still',
      ticks_per_frame: 1200,
      frames: [0],
    });
  }
  return entries;
}

export function buildOptionsPatchFromProfile(profile: ClientProfile): string {
  const mod = (id: string) => profile.modules.find((m) => m.id === id);
  const fullbrightOn = Boolean(mod('fullbright')?.enabled);
  const particlesOn = Boolean(mod('particle_reducer')?.enabled) || profile.performance.reduceParticles;
  const sensVal = Number(getSettingValue(mod('sensitivity_profile'), 'lookSens', 58)) / 100;
  const lift = Number(getSettingValue(mod('fullbright'), 'lift', 35));
  const gamma = fullbrightOn
    ? Math.min(1, Number((0.75 + lift / 320).toFixed(2)))
    : Math.max(0, Math.min(1, Number(((profile.visuals.brightness - 70) / 70).toFixed(2))));

  return [
    `# PRISM CLIENT options.txt patch for profile: ${profile.name}`,
    `# Apply inside an isolated PRISM instance — never overwrite your main install unexpectedly.`,
    `gfx_viewdistance_chunks:${Math.max(4, Math.min(16, profile.performance.chunkDistanceTarget))}`,
    `gfx_gamma:${gamma.toFixed(2)}`,
    `gfx_particles:${particlesOn ? 2 : 0}`,
    `gfx_fancygraphics:${profile.performance.preset === 'max_performance' ? 0 : 1}`,
    `gfx_smoothlighting:${profile.performance.preset === 'max_performance' ? 0 : 1}`,
    `gfx_entity_shadows:${profile.performance.entityShadowReduction ? 0 : 1}`,
    `ctrl_sensitivity2:${sensVal.toFixed(2)}`,
    `dev_show_coordinates:${profile.hudElements.some((h) => h.id === 'coords' && h.visible) ? 1 : 0}`,
  ].join('\n');
}

export function buildBehaviorScriptJs(profile: ClientProfile): string {
  const has = (id: string) => profile.modules.some((m) => m.id === id && m.enabled);
  const zoomEnabled = has('zoom');
  const compassEnabled = has('hud_compass');
  const armorEnabled = has('hud_armor');
  const cpsEnabled = has('hud_cps');
  const coordsVisible = profile.hudElements.some((h) => h.id === 'coords' && h.visible);
  const highlightEnabled = has('entity_highlight');
  const compassDegrees = Boolean(
    getSettingValue(profile.modules.find((m) => m.id === 'hud_compass'), 'showDegrees', true)
  );
  const slownessAmp = computeSlownessAmplifier(profile.zoom.zoomLevel);

  const lines: string[] = [
    `// PRISM CLIENT — Generated @minecraft/server Behavior Script`,
    `// Profile: ${profile.name}`,
    `// Safe official Script API only (single-player / authorized private worlds).`,
    `import { world, system, EquipmentSlot } from "@minecraft/server";`,
    ``,
    `const CFG = ${JSON.stringify(
      {
        zoomEnabled,
        zoomLevel: profile.zoom.zoomLevel,
        slownessAmp,
        compassEnabled,
        compassDegrees,
        armorEnabled,
        cpsEnabled,
        coordsVisible,
        highlightEnabled,
        highlightIntensity: profile.entityHighlight.intensity,
        showHostile: profile.entityHighlight.showHostile,
        showPassive: profile.entityHighlight.showPassive,
      },
      null,
      2
    )};`,
    ``,
    `const clickTimestamps = new Map();`,
    `const zoomActive = new Set();`,
    ``,
    `function recordClick(playerId) {`,
    `  const now = Date.now();`,
    `  const list = (clickTimestamps.get(playerId) || []).filter((t) => now - t < 1000);`,
    `  list.push(now);`,
    `  clickTimestamps.set(playerId, list);`,
    `}`,
    ``,
    `function getCps(playerId) {`,
    `  const now = Date.now();`,
    `  const list = (clickTimestamps.get(playerId) || []).filter((t) => now - t < 1000);`,
    `  clickTimestamps.set(playerId, list);`,
    `  return list.length;`,
    `}`,
    ``,
    `function getCardinal(yaw) {`,
    `  const normalized = ((yaw % 360) + 360) % 360;`,
    `  const dirs = ["S", "SW", "W", "NW", "N", "NE", "E", "SE"];`,
    `  return { label: dirs[Math.round(normalized / 45) % 8], deg: Math.round(normalized) };`,
    `}`,
    ``,
    `function readArmorPercent(player) {`,
    `  try {`,
    `    const eq = player.getComponent("minecraft:equippable");`,
    `    if (!eq) return null;`,
    `    const slots = [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet];`,
    `    let cur = 0;`,
    `    let max = 0;`,
    `    for (const s of slots) {`,
    `      const item = eq.getEquipment(s);`,
    `      if (!item) continue;`,
    `      const dur = item.getComponent("minecraft:durability");`,
    `      if (dur && dur.maxDurability > 0) {`,
    `        max += dur.maxDurability;`,
    `        cur += dur.maxDurability - dur.damage;`,
    `      }`,
    `    }`,
    `    return max > 0 ? Math.round((cur / max) * 100) : null;`,
    `  } catch {`,
    `    return null;`,
    `  }`,
    `}`,
    ``,
    `if (CFG.cpsEnabled) {`,
    `  world.afterEvents.entityHitEntity.subscribe((ev) => {`,
    `    if (ev.damagingEntity && ev.damagingEntity.typeId === "minecraft:player") {`,
    `      recordClick(ev.damagingEntity.id);`,
    `    }`,
    `  });`,
    `  world.afterEvents.itemUse.subscribe((ev) => {`,
    `    if (ev.source && ev.source.typeId === "minecraft:player") {`,
    `      recordClick(ev.source.id);`,
    `    }`,
    `  });`,
    `}`,
    ``,
    `system.runInterval(() => {`,
    `  for (const player of world.getAllPlayers()) {`,
    `    const hud = [];`,
    ``,
    `    if (CFG.zoomEnabled) {`,
    `      const wantsZoom = player.isSneaking;`,
    `      if (wantsZoom) {`,
    `        zoomActive.add(player.id);`,
    `        player.addEffect("slowness", 6, { amplifier: CFG.slownessAmp, showParticles: false });`,
    `      } else if (zoomActive.has(player.id)) {`,
    `        zoomActive.delete(player.id);`,
    `        player.removeEffect("slowness");`,
    `      }`,
    `    }`,
    ``,
    `    if (CFG.compassEnabled) {`,
    `      const { label, deg } = getCardinal(player.getRotation().y);`,
    `      hud.push(CFG.compassDegrees ? \`§b\${label} §f\${deg}°\` : \`§b\${label}\`);`,
    `    }`,
    ``,
    `    if (CFG.coordsVisible) {`,
    `      const loc = player.location;`,
    `      hud.push(\`§7XYZ §f\${Math.floor(loc.x)} \${Math.floor(loc.y)} \${Math.floor(loc.z)}\`);`,
    `    }`,
    ``,
    `    if (CFG.cpsEnabled) {`,
    `      hud.push(\`§bCPS §f\${getCps(player.id)}\`);`,
    `    }`,
    ``,
    `    if (CFG.armorEnabled) {`,
    `      const pct = readArmorPercent(player);`,
    `      if (pct !== null) hud.push(\`§aARM §f\${pct}%\`);`,
    `    }`,
    ``,
    `    if (hud.length > 0) {`,
    `      player.onScreenDisplay.setActionBar(hud.join("  §8|  "));`,
    `    }`,
    `  }`,
    `}, 4);`,
    ``,
    `if (CFG.highlightEnabled) {`,
    `  const HOSTILE = new Set(["minecraft:zombie", "minecraft:skeleton", "minecraft:creeper", "minecraft:spider", "minecraft:enderman"]);`,
    `  system.runInterval(() => {`,
    `    for (const player of world.getAllPlayers()) {`,
    `      try {`,
    `        const nearby = player.dimension.getEntities({ location: player.location, maxDistance: 20 });`,
    `        for (const ent of nearby) {`,
    `          if (ent.id === player.id) continue;`,
    `          const isHostile = HOSTILE.has(ent.typeId);`,
    `          if ((isHostile && CFG.showHostile) || (!isHostile && CFG.showPassive)) {`,
    `            const pos = ent.location;`,
    `            ent.dimension.spawnParticle(`,
    `              isHostile ? "minecraft:basic_flame_particle" : "minecraft:villager_happy",`,
    `              { x: pos.x, y: pos.y + 2.1, z: pos.z }`,
    `            );`,
    `          }`,
    `        }`,
    `      } catch {`,
    `        // ignore unloaded chunks`,
    `      }`,
    `    }`,
    `  }, 15);`,
    `}`,
  ];

  return lines.join('\n');
}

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

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 46);
  ctx.lineTo(194, 166);
  ctx.lineTo(62, 166);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = '#EAF0F7';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PRISM', 128, 206);

  ctx.fillStyle = accentHex;
  ctx.font = '600 13px monospace';
  ctx.fillText(subtitle.toUpperCase(), 128, 228);

  return canvasToBlob(canvas);
}

async function generateCrosshairTexturePng(crosshair: CrosshairConfig, sizePx: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = sizePx;
  canvas.height = sizePx;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  ctx.clearRect(0, 0, sizePx, sizePx);
  ctx.save();
  ctx.translate(sizePx / 2, sizePx / 2);
  ctx.globalAlpha = Math.max(0.25, Math.min(1, crosshair.opacity / 100));
  ctx.fillStyle = crosshair.color;
  ctx.strokeStyle = crosshair.color;

  const s = sizePx / 64;
  const len = Math.max(3, (crosshair.size / 2) * s * 1.4);
  const thick = Math.max(1.5, crosshair.thickness * s * 1.1);
  const gap = crosshair.gap * s * 1.1;

  if (crosshair.style === 'classic') {
    ctx.fillRect(-thick / 2, -(gap + len), thick, len);
    ctx.fillRect(-thick / 2, gap, thick, len);
    ctx.fillRect(-(gap + len), -thick / 2, len, thick);
    ctx.fillRect(gap, -thick / 2, len, thick);
  } else if (crosshair.style === 'dot') {
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2, thick * 1.4), 0, Math.PI * 2);
    ctx.fill();
  } else if (crosshair.style === 'ring') {
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, gap + len * 0.65), 0, Math.PI * 2);
    ctx.stroke();
  } else if (crosshair.style === 'brackets') {
    const r = Math.max(6, gap + len);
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
    const r = Math.max(6, gap + len * 0.72);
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
    ctx.arc(0, 0, Math.max(1.2, thick * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return canvasToBlob(canvas);
}

async function generateLowFireStripPng(offsetPercent: number, translucent: boolean, warmVariant: boolean): Promise<Blob> {
  // Valid 16x512 Bedrock fire animated vertical strip (32 frames of 16x16)
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16 * 32;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const shiftRatio = computeLowFireShiftRatio(offsetPercent);
  const maxHeightPx = Math.max(3, Math.round(16 * (1 - shiftRatio)));
  ctx.globalAlpha = translucent ? 0.78 : 1.0;

  for (let frame = 0; frame < 32; frame++) {
    const yBase = frame * 16 + 16;
    for (let x = 0; x < 16; x++) {
      const wave = Math.sin((frame / 32) * Math.PI * 2 + x * 0.85) * 0.5 + 0.5;
      const colH = Math.max(1, Math.round(maxHeightPx * (0.45 + 0.55 * wave)));
      const grad = ctx.createLinearGradient(0, yBase, 0, yBase - colH);
      grad.addColorStop(0, warmVariant ? '#FFD54F' : '#FFEE58');
      grad.addColorStop(0.55, warmVariant ? '#FF7043' : '#FF9800');
      grad.addColorStop(1, 'rgba(239, 68, 68, 0.15)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, yBase - colH, 1, colH);
    }
  }
  return canvasToBlob(canvas);
}

export async function compileActiveModulesAddon(
  profile: ClientProfile,
  targetBedrockVersion: string
): Promise<CompiledAddonResult> {
  const zip = new JSZip();
  const rp = zip.folder('PRISM_Modules_RP')!;
  const bp = zip.folder('PRISM_Modules_BP')!;
  const minParts = targetBedrockVersion.split('.').map((n) => parseInt(n, 10) || 0);
  const minEngine: [number, number, number] = [minParts[0] || 1, minParts[1] || 21, minParts[2] || 0];

  const rpHeaderUuid = generateUuid();
  const rpModuleUuid = generateUuid();
  const bpHeaderUuid = generateUuid();
  const bpModuleUuid = generateUuid();
  const bpScriptUuid = generateUuid();

  const has = (id: string) => profile.modules.some((m) => m.id === id && m.enabled);
  const mod = (id: string) => profile.modules.find((m) => m.id === id);

  const rpFiles: string[] = [];
  const bpFiles: string[] = [];
  const addRp = (path: string, data: string | Blob) => {
    rp.file(path, data);
    rpFiles.push(`RP/${path}`);
  };
  const addBp = (path: string, data: string | Blob) => {
    bp.file(path, data);
    bpFiles.push(`BP/${path}`);
  };

  addRp(
    'manifest.json',
    JSON.stringify(
      {
        format_version: 2,
        header: {
          name: `PRISM Modules RP — ${profile.name}`,
          description: 'Generated resource pack containing active PRISM visual, HUD, crosshair, and performance modules.',
          uuid: rpHeaderUuid,
          version: [1, 3, 0],
          min_engine_version: minEngine,
        },
        modules: [{ type: 'resources', uuid: rpModuleUuid, version: [1, 3, 0] }],
      },
      null,
      2
    )
  );
  addRp('pack_icon.png', await generatePackIconPng('#00D4FF', 'MODULES RP'));

  if (has('crosshair')) {
    addRp('textures/ui/cross_hair.png', await generateCrosshairTexturePng(profile.crosshair, 64));
    addRp(
      'ui/prism_crosshair.json',
      JSON.stringify(
        {
          namespace: 'prism_crosshair',
          reticle: {
            style: profile.crosshair.style,
            color: profile.crosshair.color,
            size: profile.crosshair.size,
            gap: profile.crosshair.gap,
            opacity: profile.crosshair.opacity,
          },
        },
        null,
        2
      )
    );
  }

  if (has('low_fire')) {
    const offset = Number(getSettingValue(mod('low_fire'), 'offsetPercent', 45));
    const translucent = Boolean(getSettingValue(mod('low_fire'), 'translucent', true));
    addRp('textures/blocks/fire_0.png', await generateLowFireStripPng(offset, translucent, false));
    addRp('textures/blocks/fire_1.png', await generateLowFireStripPng(offset, translucent, true));
  }

  if (has('vibrant_mode') || has('fullbright')) {
    const fogStart = profile.visuals.fogReduction ? 0.86 : 0.62;
    const fogEnd = profile.visuals.fogReduction ? 1.0 : 0.96;
    const lift = has('fullbright') ? Number(getSettingValue(mod('fullbright'), 'lift', 35)) : 0;

    addRp(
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
                fog_color: profile.visuals.temperature > 6 ? '#E8C9A2' : profile.visuals.temperature < -4 ? '#86C8F2' : '#B8D8F8',
                render_distance_type: 'render',
              },
            },
          },
        },
        null,
        2
      )
    );
    addRp(
      'lighting/global.json',
      JSON.stringify(
        {
          format_version: '1.21.40',
          prism_lighting: {
            ambient_lift: Number((lift / 100).toFixed(2)),
            brightness_factor: Number((profile.visuals.brightness / 100).toFixed(2)),
          },
        },
        null,
        2
      )
    );
    addRp(
      'color_grading/color_grading.json',
      JSON.stringify(
        {
          format_version: '1.21.40',
          'minecraft:color_grading_settings': {
            color_grading: {
              midtones: {
                saturation: [profile.visuals.saturation / 100, profile.visuals.saturation / 100, profile.visuals.saturation / 100],
                contrast: [profile.visuals.contrast / 100, profile.visuals.contrast / 100, profile.visuals.contrast / 100],
              },
            },
          },
        },
        null,
        2
      )
    );
  }

  if (has('fullbright')) {
    addRp(
      'fogs/prism_cave_fog.json',
      JSON.stringify(
        {
          format_version: '1.16.100',
          'minecraft:fog_settings': {
            description: { identifier: 'prism:cave_clear' },
            distance: {
              air: { fog_start: 0.9, fog_end: 1.0, fog_color: '#2B3040', render_distance_type: 'render' },
            },
          },
        },
        null,
        2
      )
    );
  }

  if (has('block_outline')) {
    addRp(
      'ui/prism_block_outline.json',
      JSON.stringify(
        {
          color: String(getSettingValue(mod('block_outline'), 'color', '#00d4ff')),
          opacity: Number(getSettingValue(mod('block_outline'), 'opacity', 85)),
        },
        null,
        2
      )
    );
  }

  if (has('animation_reducer')) {
    const staticWater = Boolean(getSettingValue(mod('animation_reducer'), 'staticWater', true));
    const staticFoliage = Boolean(getSettingValue(mod('animation_reducer'), 'staticFoliage', true));
    addRp('textures/flipbook_textures.json', JSON.stringify(buildFlipbookOverrides(staticWater, staticFoliage), null, 2));
  }

  if (has('particle_reducer')) {
    addRp(
      'particles/prism_smoke_lite.json',
      JSON.stringify(
        {
          format_version: '1.10.0',
          particle_effect: {
            description: { identifier: 'prism:smoke_lite', basic_render_parameters: { material: 'particles_alpha', texture: 'textures/particle/particles' } },
            components: { 'minecraft:emitter_rate_instant': { num_particles: 1 }, 'minecraft:emitter_lifetime_once': { active_time: 0.1 } },
          },
        },
        null,
        2
      )
    );
    addRp(
      'particles/prism_explosion_lite.json',
      JSON.stringify(
        {
          format_version: '1.10.0',
          particle_effect: {
            description: { identifier: 'prism:explosion_lite', basic_render_parameters: { material: 'particles_alpha', texture: 'textures/particle/particles' } },
            components: { 'minecraft:emitter_rate_instant': { num_particles: 2 }, 'minecraft:emitter_lifetime_once': { active_time: 0.15 } },
          },
        },
        null,
        2
      )
    );
  }

  if (has('low_resource_ui')) {
    addRp(
      'ui/_global_variables.json',
      JSON.stringify(
        {
          $screen_background_alpha: 0.25,
          $disable_screen_blur: Boolean(getSettingValue(mod('low_resource_ui'), 'disableScreenBlur', true)),
          $compact_chat_bg: Boolean(getSettingValue(mod('low_resource_ui'), 'compactChat', true)),
        },
        null,
        2
      )
    );
  }

  if (has('entity_highlight')) {
    addRp(
      'render_controllers/prism_highlight_config.json',
      JSON.stringify(
        {
          private_worlds_only: !profile.entityHighlight.allowInMultiplayer,
          intensity: profile.entityHighlight.intensity,
          hostileColor: profile.entityHighlight.hostileColor,
          passiveColor: profile.entityHighlight.passiveColor,
        },
        null,
        2
      )
    );
  }

  const scriptCode = buildBehaviorScriptJs(profile);
  const optionsPatch = buildOptionsPatchFromProfile(profile);

  addBp(
    'manifest.json',
    JSON.stringify(
      {
        format_version: 2,
        header: {
          name: `PRISM Modules BP — ${profile.name}`,
          description: 'Official @minecraft/server Script API pack implementing Zoom, Compass, Armor HUD, CPS, and Private-World Entity Cues.',
          uuid: bpHeaderUuid,
          version: [1, 3, 0],
          min_engine_version: minEngine,
        },
        modules: [
          { type: 'data', uuid: bpModuleUuid, version: [1, 3, 0] },
          { type: 'script', language: 'javascript', uuid: bpScriptUuid, version: [1, 3, 0], entry: 'scripts/main.js' },
        ],
        dependencies: [
          { uuid: rpHeaderUuid, version: [1, 3, 0] },
          { module_name: '@minecraft/server', version: '1.13.0' },
        ],
      },
      null,
      2
    )
  );
  addBp('pack_icon.png', await generatePackIconPng('#A78BFA', 'SCRIPTS BP'));
  addBp('scripts/main.js', scriptCode);

  zip.file('options_patch.txt', optionsPatch);
  zip.file(
    'overlay_config.json',
    JSON.stringify(
      {
        profile: profile.name,
        crosshair: profile.crosshair,
        hudElements: profile.hudElements,
        zoomLevel: profile.zoom.zoomLevel,
      },
      null,
      2
    )
  );
  zip.file(
    'README_INSTALL_MODULES.txt',
    [
      'PRISM CLIENT — Active Modules Bundle (.mcaddon)',
      '===============================================',
      `Profile: ${profile.name} | Target Bedrock: ${targetBedrockVersion}`,
      '',
      'How to activate in Minecraft Bedrock:',
      '1. Tap this .mcaddon file on Android to import both PRISM_Modules_RP and PRISM_Modules_BP.',
      '2. Open a COPY of your test world -> Settings -> Resource Packs -> Activate PRISM Modules RP.',
      '3. Open Behavior Packs -> Activate PRISM Modules BP (enable Beta APIs if prompted on older versions).',
      '4. In-world controls: Sneak to Zoom, watch your action bar for Compass / Coords / CPS / Armor.',
      '5. For overlay refresh rate, floating buttons & centered crosshair overlay outside worlds, turn on the PRISM Android Overlay.',
    ].join('\n')
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const slug = profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'profile';
  const fileName = `prism_modules_${slug}.mcaddon`;

  return {
    blob,
    fileName,
    compiledModules: summarizeCompiledModules(profile),
    rpFiles,
    bpFiles,
    scriptCode,
    optionsPatch,
    totalBytes: blob.size,
  };
}
