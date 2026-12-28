import type {
  AppSettings,
  ClientModule,
  ClientProfile,
  CrosshairConfig,
  EntityHighlightConfig,
  HudElementState,
  PerformanceConfig,
  PerformancePresetId,
  PrismWorkspaceState,
  StagedPack,
  VisualConfig,
  ZoomConfig,
} from '../types/prism';

export const ASSETS = {
  heroLandscape: '/src/assets/images/prism_hero_landscape_1798465367977.jpg',
  visualPreview: '/src/assets/images/prism_visual_preview_1798465368486.jpg',
  hudArena: '/src/assets/images/prism_hud_arena_1798465368923.jpg',
  packEmblem: '/src/assets/images/prism_pack_emblem_1798465370141.jpg',
} as const;

export const BEDROCK_VERSIONS = [
  '1.21.60',
  '1.21.50',
  '1.21.40',
  '1.21.20',
  '1.21.0',
  '1.20.80',
] as const;

export const VISUAL_PRESETS: {
  id: VisualConfig['preset'];
  name: string;
  tagline: string;
  swatches: [string, string, string];
}[] = [
  {
    id: 'prism_vibrant',
    name: 'PRISM Vibrant',
    tagline: 'Balanced cyan clarity and crisp daylight contrast.',
    swatches: ['#00D4FF', '#3B82F6', '#0E172A'],
  },
  {
    id: 'ultra_color',
    name: 'Ultra Color',
    tagline: 'Rich foliage, high saturation skies, vivid water.',
    swatches: ['#22D3EE', '#22C55E', '#F97316'],
  },
  {
    id: 'natural',
    name: 'Natural',
    tagline: 'True-to-vanilla grading with subtle light lift.',
    swatches: ['#86EFAC', '#93C5FD', '#78716C'],
  },
  {
    id: 'cinematic',
    name: 'Cinematic',
    tagline: 'Warm golden highlights and deeper shadow contrast.',
    swatches: ['#F59E0B', '#D97706', '#1E293B'],
  },
  {
    id: 'performance',
    name: 'Performance',
    tagline: 'Clean low-overhead flat palette with reduced fog.',
    swatches: ['#94A3B8', '#38BDF8', '#0F172A'],
  },
  {
    id: 'custom',
    name: 'Custom',
    tagline: 'Manual color grading tuned to your display.',
    swatches: ['#A78BFA', '#00D4FF', '#1E1B4B'],
  },
];

export const PERFORMANCE_PRESET_CONFIG: Record<
  Exclude<PerformancePresetId, 'custom'>,
  Omit<PerformanceConfig, 'preset'>
> = {
  max_performance: {
    reduceParticles: true,
    reduceAnimations: true,
    simplifyWater: true,
    disableWeatherOverlay: true,
    chunkDistanceTarget: 6,
    entityShadowReduction: true,
  },
  balanced: {
    reduceParticles: false,
    reduceAnimations: false,
    simplifyWater: false,
    disableWeatherOverlay: false,
    chunkDistanceTarget: 10,
    entityShadowReduction: true,
  },
  enhanced_visuals: {
    reduceParticles: false,
    reduceAnimations: false,
    simplifyWater: false,
    disableWeatherOverlay: false,
    chunkDistanceTarget: 14,
    entityShadowReduction: false,
  },
};

export function createDefaultModules(): ClientModule[] {
  return [
    {
      id: 'zoom',
      name: 'Zoom',
      description: 'Smooth optical FOV zoom with adjustable magnification and mobile trigger placement.',
      category: 'combat',
      icon: 'search',
      enabled: true,
      compatibility: 'experimental',
      compatibilityNote:
        'Uses WI Zoom-style projective FOV math (2x–50x) and sends control packets over local IPC (prism_zoom_ipc). Real camera FOV narrowing on servers without a Behavior Pack requires a compatible native ARM64 camera adapter (libprism_loader.so) — the Android overlay never simulates zoom with screen magnification.',
      minBedrockVersion: '1.20.80',
      mechanism: 'Camera FOV adapter (prism_zoom_ipc) + separate overlay trigger',
      settings: [
        { key: 'zoomLevel', label: 'Zoom Level', type: 'slider', value: 4.0, min: 2.0, max: 50.0, step: 0.5, unit: 'x' },
        { key: 'transitionMs', label: 'Transition Speed', type: 'slider', value: 180, min: 80, max: 450, step: 10, unit: 'ms' },
        { key: 'sensitivityScale', label: 'Sensitivity Scale', type: 'slider', value: 0.8, min: 0.1, max: 1.5, step: 0.05, unit: 'x' },
        { key: 'mobileButton', label: 'Mobile Zoom Button', type: 'toggle', value: true },
      ],
    },
    {
      id: 'entity_highlight',
      name: 'Entity Highlight',
      description: 'High-visibility outlines for mobs and dropped items in private or server-authorized worlds.',
      category: 'combat',
      icon: 'scan',
      enabled: false,
      compatibility: 'restricted',
      compatibilityNote:
        'Disabled by default for multiplayer. Uses documented Bedrock entity render-controller packs only — never reads memory or detects hidden players.',
      minBedrockVersion: '1.20.80',
      mechanism: 'Entity render_controllers material pack (private worlds only)',
      settings: [
        { key: 'intensity', label: 'Outline Intensity', type: 'slider', value: 65, min: 10, max: 100, step: 5, unit: '%' },
        { key: 'hostileColor', label: 'Hostile Tint', type: 'color', value: '#ff4d6d' },
        { key: 'passiveColor', label: 'Passive Tint', type: 'color', value: '#00d4ff' },
        { key: 'allowPrivateOnly', label: 'Private Worlds Only', type: 'toggle', value: true },
      ],
    },
    {
      id: 'crosshair',
      name: 'Custom Crosshair',
      description: 'Crisp precision crosshair styles exported directly as a Bedrock UI texture atlas.',
      category: 'combat',
      icon: 'crosshair',
      enabled: true,
      compatibility: 'supported',
      compatibilityNote: 'Uses standard textures/ui/icons.png crosshair replacement inside a .mcpack.',
      minBedrockVersion: '1.20.0',
      mechanism: 'UI crosshair sprite atlas resource pack',
      settings: [
        {
          key: 'style',
          label: 'Reticle Style',
          type: 'select',
          value: 'prism',
          options: [
            { value: 'classic', label: 'Classic Cross' },
            { value: 'dot', label: 'Precision Dot' },
            { value: 'ring', label: 'Minimal Ring' },
            { value: 'brackets', label: 'PvP Brackets' },
            { value: 'prism', label: 'PRISM Diamond' },
          ],
        },
        { key: 'size', label: 'Size', type: 'slider', value: 16, min: 8, max: 32, step: 1, unit: 'px' },
        { key: 'gap', label: 'Center Gap', type: 'slider', value: 3, min: 0, max: 12, step: 1, unit: 'px' },
        { key: 'color', label: 'Crosshair Color', type: 'color', value: '#00d4ff' },
      ],
    },
    {
      id: 'sensitivity_profile',
      name: 'Sensitivity Profiles',
      description: 'Separate touch look sensitivity targets for exploration, building, and PvP.',
      category: 'combat',
      icon: 'sliders',
      enabled: true,
      compatibility: 'supported',
      compatibilityNote: 'Saved inside PRISM profiles as a reference guide for Bedrock touch settings.',
      minBedrockVersion: '1.20.0',
      mechanism: 'Profile configuration preset',
      settings: [
        { key: 'lookSens', label: 'Look Sensitivity', type: 'slider', value: 58, min: 10, max: 100, step: 2, unit: '%' },
        { key: 'spyglassSens', label: 'Zoomed Sensitivity', type: 'slider', value: 26, min: 5, max: 80, step: 1, unit: '%' },
        { key: 'swapJumpSneak', label: 'Left-Handed Controls', type: 'toggle', value: false },
      ],
    },
    {
      id: 'vibrant_mode',
      name: 'Vibrant Visuals',
      description: 'Boosted color grading, atmospheric fog tinting, and crisp biome clarity.',
      category: 'visual',
      icon: 'sun',
      enabled: true,
      compatibility: 'experimental',
      compatibilityNote:
        'Exports fogs & lighting JSON tuned for Bedrock Vibrant Visuals / Deferred Technical Preview on compatible devices.',
      minBedrockVersion: '1.21.20',
      mechanism: 'Bedrock fogs & lighting JSON resource pack',
      settings: [
        { key: 'saturation', label: 'Saturation', type: 'slider', value: 128, min: 50, max: 180, step: 2, unit: '%' },
        { key: 'contrast', label: 'Contrast', type: 'slider', value: 108, min: 70, max: 150, step: 2, unit: '%' },
        { key: 'fogReduction', label: 'Clear Distant Fog', type: 'toggle', value: true },
      ],
    },
    {
      id: 'low_fire',
      name: 'Low Fire Overlay',
      description: 'Lowers first-person flame height so combat sightlines stay readable when ignited.',
      category: 'visual',
      icon: 'flame',
      enabled: true,
      compatibility: 'supported',
      compatibilityNote: 'Standard blocks/fire_0 & fire_1 texture offset inside a Bedrock resource pack.',
      minBedrockVersion: '1.20.0',
      mechanism: 'First-person fire texture override',
      settings: [
        { key: 'offsetPercent', label: 'Lower Amount', type: 'slider', value: 45, min: 15, max: 75, step: 5, unit: '%' },
        { key: 'translucent', label: 'Soft Transparency', type: 'toggle', value: true },
      ],
    },
    {
      id: 'block_outline',
      name: 'Block Outline',
      description: 'High-contrast selection wireframe for precise bridging and building on mobile.',
      category: 'visual',
      icon: 'box',
      enabled: true,
      compatibility: 'supported',
      compatibilityNote: 'Applies cleanly through Bedrock resource pack selection highlight styling.',
      minBedrockVersion: '1.20.0',
      mechanism: 'Selection box material/outline resource pack',
      settings: [
        { key: 'color', label: 'Outline Color', type: 'color', value: '#00d4ff' },
        { key: 'opacity', label: 'Opacity', type: 'slider', value: 85, min: 20, max: 100, step: 5, unit: '%' },
      ],
    },
    {
      id: 'fullbright',
      name: 'Gamma / Fullbright',
      description: 'Improves dark cave visibility using documented night-vision lighting ramps.',
      category: 'visual',
      icon: 'moon',
      enabled: false,
      compatibility: 'experimental',
      compatibilityNote:
        'Standard lightmap tweaking varies by Bedrock rendering pipeline (RenderDragon vs Vibrant Visuals).',
      minBedrockVersion: '1.20.80',
      mechanism: 'Color grading / lightmap curve pack',
      settings: [
        { key: 'lift', label: 'Shadow Lift', type: 'slider', value: 35, min: 10, max: 80, step: 5, unit: '%' },
      ],
    },
    {
      id: 'particle_reducer',
      name: 'Particle Reducer',
      description: 'Replaces heavy explosion, smoke, and rain particles with lightweight sprites.',
      category: 'performance',
      icon: 'wind',
      enabled: false,
      compatibility: 'supported',
      compatibilityNote: 'Reduces overdraw via lightweight transparent particle definitions inside a .mcpack.',
      minBedrockVersion: '1.20.0',
      mechanism: 'Lightweight particle JSON/texture overrides',
      settings: [
        { key: 'explosionTrim', label: 'Trim Explosion Smoke', type: 'toggle', value: true },
        { key: 'weatherTrim', label: 'Hide Heavy Rain', type: 'toggle', value: false },
      ],
    },
    {
      id: 'animation_reducer',
      name: 'Animation Reducer',
      description: 'Disables high-frequency animated water, magma, and foliage flipbook textures.',
      category: 'performance',
      icon: 'zap',
      enabled: false,
      compatibility: 'supported',
      compatibilityNote: 'Uses flipbook_textures.json overrides in PRISM Performance .mcpack.',
      minBedrockVersion: '1.20.0',
      mechanism: 'Static flipbook texture pack override',
      settings: [
        { key: 'staticWater', label: 'Static Water Surfaces', type: 'toggle', value: true },
        { key: 'staticFoliage', label: 'Minimal Plant Sway', type: 'toggle', value: true },
      ],
    },
    {
      id: 'low_resource_ui',
      name: 'Low-Resource Pack',
      description: 'Strips redundant UI animations and blurs to lighten Bedrock menu overhead.',
      category: 'performance',
      icon: 'gauge',
      enabled: false,
      compatibility: 'supported',
      compatibilityNote: 'Bundles cleanly with PRISM Performance .mcpack; does not alter Minecraft memory.',
      minBedrockVersion: '1.20.0',
      mechanism: 'Minimal UI JSON resource pack',
      settings: [
        { key: 'disableScreenBlur', label: 'Remove Menu Blur', type: 'toggle', value: true },
        { key: 'compactChat', label: 'Compact Chat Background', type: 'toggle', value: true },
      ],
    },
    {
      id: 'hud_fps',
      name: 'FPS Counter',
      description: 'Clean tabular frame-rate readout positioned in the HUD layout studio.',
      category: 'hud',
      icon: 'activity',
      enabled: true,
      compatibility: 'experimental',
      compatibilityNote:
        'Live FPS overlay inside Minecraft requires OS-level permission or supported UI pack telemetry.',
      minBedrockVersion: '1.20.0',
      mechanism: 'HUD layout studio & companion overlay config',
      settings: [
        { key: 'scale', label: 'Scale', type: 'slider', value: 1.0, min: 0.6, max: 1.5, step: 0.05, unit: 'x' },
        { key: 'background', label: 'Backdrop Plate', type: 'toggle', value: true },
      ],
    },
    {
      id: 'hud_cps',
      name: 'CPS Counter',
      description: 'Clicks/taps per second counter tuned for PvP pacing checks.',
      category: 'hud',
      icon: 'pointer',
      enabled: true,
      compatibility: 'experimental',
      compatibilityNote: 'Previewed live in PRISM HUD Editor; Bedrock vanilla UI lacks raw global tap hooks.',
      minBedrockVersion: '1.20.0',
      mechanism: 'HUD layout studio preset',
      settings: [
        { key: 'scale', label: 'Scale', type: 'slider', value: 1.0, min: 0.6, max: 1.5, step: 0.05, unit: 'x' },
      ],
    },
    {
      id: 'hud_keystrokes',
      name: 'Keystrokes Overlay',
      description: 'Displays movement keys (W A S D) with responsive press state highlighting.',
      category: 'hud',
      icon: 'keyboard',
      enabled: true,
      compatibility: 'supported',
      compatibilityNote: 'Exports layout coordinates for PRISM Android companion overlay & HUD previews.',
      minBedrockVersion: '1.20.0',
      mechanism: 'HUD layout JSON export',
      settings: [
        { key: 'scale', label: 'Scale', type: 'slider', value: 0.95, min: 0.6, max: 1.4, step: 0.05, unit: 'x' },
      ],
    },
    {
      id: 'hud_compass',
      name: 'Direction Compass',
      description: 'Cardinal bearing bar (NW · N · NE · E) aligned to top center.',
      category: 'hud',
      icon: 'compass',
      enabled: true,
      compatibility: 'supported',
      compatibilityNote: 'Compatible with private world add-on scripting and HUD studio presets.',
      minBedrockVersion: '1.20.80',
      mechanism: 'JSON UI + optional Script API HUD',
      settings: [
        { key: 'showDegrees', label: 'Show Degrees', type: 'toggle', value: true },
      ],
    },
    {
      id: 'hud_armor',
      name: 'Armor Status HUD',
      description: 'At-a-glance durability bars for equipped armor slots.',
      category: 'hud',
      icon: 'shield',
      enabled: false,
      compatibility: 'supported',
      compatibilityNote: 'Uses Bedrock JSON UI bindings inside resource packs where supported.',
      minBedrockVersion: '1.20.0',
      mechanism: 'JSON UI durability binding pack',
      settings: [
        { key: 'percentText', label: 'Show Percent Text', type: 'toggle', value: true },
      ],
    },
  ];
}

export function createDefaultHudElements(): HudElementState[] {
  return [
    { id: 'fps', label: 'FPS', visible: true, x: 3, y: 4, scale: 1.0, opacity: 92, showBackground: true },
    { id: 'cps', label: 'CPS', visible: true, x: 3, y: 15, scale: 1.0, opacity: 92, showBackground: true },
    { id: 'timer', label: 'Session Timer', visible: true, x: 3, y: 26, scale: 0.95, opacity: 90, showBackground: true },
    { id: 'compass', label: 'Compass', visible: true, x: 38, y: 4, scale: 1.0, opacity: 90, showBackground: true },
    { id: 'keystrokes', label: 'Keystrokes', visible: true, x: 80, y: 6, scale: 0.95, opacity: 88, showBackground: true },
    { id: 'coords', label: 'Coords', visible: true, x: 3, y: 80, scale: 0.95, opacity: 88, showBackground: true },
    { id: 'armor', label: 'Armor HUD', visible: false, x: 82, y: 64, scale: 0.95, opacity: 90, showBackground: true },
    { id: 'zoomBtn', label: 'Zoom Button', visible: true, x: 84, y: 78, scale: 1.0, opacity: 95, showBackground: true },
  ];
}

export const DEFAULT_VISUALS: VisualConfig = {
  preset: 'prism_vibrant',
  saturation: 128,
  contrast: 108,
  brightness: 104,
  temperature: -4,
  bloomGlow: 32,
  fogReduction: true,
  vibrantPackEnabled: true,
};

export const DEFAULT_ZOOM: ZoomConfig = {
  enabled: true,
  zoomLevel: 3.0,
  transitionMs: 180,
  sensitivityScale: 0.5,
  holdMode: 'hold',
  showMobileButton: true,
  buttonCorner: 'bottom-right',
};

export const DEFAULT_ENTITY_HIGHLIGHT: EntityHighlightConfig = {
  enabled: false,
  allowInMultiplayer: false,
  intensity: 65,
  hostileColor: '#ff4d6d',
  passiveColor: '#00d4ff',
  itemColor: '#facc15',
  showHostile: true,
  showPassive: false,
  showItems: true,
};

export const DEFAULT_CROSSHAIR: CrosshairConfig = {
  style: 'prism',
  color: '#00d4ff',
  size: 16,
  thickness: 2,
  gap: 3,
  opacity: 92,
  centerDot: true,
};

export const DEFAULT_PERFORMANCE: PerformanceConfig = {
  preset: 'balanced',
  reduceParticles: false,
  reduceAnimations: false,
  simplifyWater: false,
  disableWeatherOverlay: false,
  chunkDistanceTarget: 10,
  entityShadowReduction: true,
};

export const DEFAULT_SETTINGS: AppSettings = {
  accentTheme: 'cyan',
  targetBedrockVersion: '1.21.60',
  reducedMotion: false,
  showCompatibilityNotes: true,
  confirmBeforePackExport: true,
  preferredLaunchMode: 'official',
  snapHudToGrid: true,
  notificationsEnabled: true,
};

export function createStarterPacks(): StagedPack[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'pack-prism-vibrant',
      name: 'PRISM Vibrant Visuals',
      fileName: 'prism_vibrant_visuals.mcpack',
      extension: 'mcpack',
      source: 'builtin',
      category: 'visual',
      description: 'Color grading, atmospheric fog tuning, and balanced contrast JSON for Bedrock 1.21+.',
      version: '1.2.0',
      minBedrockVersion: '1.21.20',
      sizeBytes: 18420,
      createdAt: now,
      enabledInWorkspace: true,
      compatibility: 'experimental',
      builderType: 'vibrant',
    },
    {
      id: 'pack-prism-perf',
      name: 'PRISM Lite Performance',
      fileName: 'prism_lite_performance.mcpack',
      extension: 'mcpack',
      source: 'builtin',
      category: 'performance',
      description: 'Lightweight particles, reduced flipbook animations, and minimal menu blur overrides.',
      version: '1.1.0',
      minBedrockVersion: '1.20.0',
      sizeBytes: 12340,
      createdAt: now,
      enabledInWorkspace: false,
      compatibility: 'supported',
      builderType: 'performance',
    },
    {
      id: 'pack-prism-crosshair',
      name: 'PRISM Precision Crosshair',
      fileName: 'prism_precision_crosshair.mcpack',
      extension: 'mcpack',
      source: 'builtin',
      category: 'hud',
      description: 'High-contrast PNG crosshair generated directly from your selected reticle style and color.',
      version: '1.0.4',
      minBedrockVersion: '1.20.0',
      sizeBytes: 8120,
      createdAt: now,
      enabledInWorkspace: true,
      compatibility: 'supported',
      builderType: 'crosshair',
    },
  ];
}

export function createDefaultProfiles(): ClientProfile[] {
  const now = new Date().toISOString();
  const baseModules = () => createDefaultModules();

  const competitiveModules = baseModules().map((m) => ({
    ...m,
    enabled: ['zoom', 'crosshair', 'low_fire', 'block_outline', 'sensitivity_profile', 'hud_fps', 'hud_cps', 'hud_keystrokes', 'hud_compass', 'hud_armor'].includes(m.id),
  }));

  const performanceModules = baseModules().map((m) => ({
    ...m,
    enabled: ['particle_reducer', 'animation_reducer', 'low_resource_ui', 'low_fire', 'hud_fps', 'crosshair'].includes(m.id),
  }));

  const vibrantModules = baseModules().map((m) => ({
    ...m,
    enabled: ['vibrant_mode', 'zoom', 'block_outline', 'crosshair', 'hud_compass'].includes(m.id),
  }));

  const survivalModules = baseModules().map((m) => ({
    ...m,
    enabled: ['zoom', 'vibrant_mode', 'crosshair', 'hud_compass', 'hud_armor', 'low_fire'].includes(m.id),
  }));

  const creativeModules = baseModules().map((m) => ({
    ...m,
    enabled: ['vibrant_mode', 'block_outline', 'zoom', 'fullbright'].includes(m.id),
  }));

  return [
    {
      id: 'profile-competitive',
      name: 'Competitive',
      description: 'Crisp sightlines, low fire, custom crosshair, and full PvP HUD layout.',
      isBuiltIn: true,
      updatedAt: now,
      modules: competitiveModules,
      visuals: { ...DEFAULT_VISUALS, preset: 'prism_vibrant', saturation: 120, fogReduction: true },
      zoom: { ...DEFAULT_ZOOM, zoomLevel: 3.0 },
      entityHighlight: { ...DEFAULT_ENTITY_HIGHLIGHT },
      crosshair: { ...DEFAULT_CROSSHAIR, style: 'prism', color: '#00d4ff' },
      performance: { ...DEFAULT_PERFORMANCE, preset: 'balanced' },
      hudElements: createDefaultHudElements().map((h) => (h.id === 'armor' ? { ...h, visible: true } : h)),
      selectedPackIds: ['pack-prism-crosshair', 'pack-prism-perf'],
    },
    {
      id: 'profile-performance',
      name: 'Performance',
      description: 'Reduced particles, static water animations, and clean low-overhead visuals.',
      isBuiltIn: true,
      updatedAt: now,
      modules: performanceModules,
      visuals: {
        ...DEFAULT_VISUALS,
        preset: 'performance',
        saturation: 100,
        contrast: 100,
        brightness: 104,
        temperature: 0,
        bloomGlow: 0,
        fogReduction: true,
      },
      zoom: { ...DEFAULT_ZOOM, zoomLevel: 2.5 },
      entityHighlight: { ...DEFAULT_ENTITY_HIGHLIGHT },
      crosshair: { ...DEFAULT_CROSSHAIR, style: 'classic', color: '#ffffff' },
      performance: { preset: 'max_performance', ...PERFORMANCE_PRESET_CONFIG.max_performance },
      hudElements: createDefaultHudElements().map((h) => ({
        ...h,
        visible: h.id === 'fps' || h.id === 'coords' || h.id === 'zoomBtn',
      })),
      selectedPackIds: ['pack-prism-perf'],
    },
    {
      id: 'profile-vibrant',
      name: 'Vibrant',
      description: 'Maximum color depth, subtle aurora contrast, and clear daylight fog.',
      isBuiltIn: true,
      updatedAt: now,
      modules: vibrantModules,
      visuals: {
        ...DEFAULT_VISUALS,
        preset: 'ultra_color',
        saturation: 158,
        contrast: 116,
        brightness: 106,
        temperature: 2,
        bloomGlow: 55,
        fogReduction: true,
      },
      zoom: { ...DEFAULT_ZOOM, zoomLevel: 3.5 },
      entityHighlight: { ...DEFAULT_ENTITY_HIGHLIGHT },
      crosshair: { ...DEFAULT_CROSSHAIR, style: 'dot', color: '#ffffff' },
      performance: { preset: 'enhanced_visuals', ...PERFORMANCE_PRESET_CONFIG.enhanced_visuals },
      hudElements: createDefaultHudElements().map((h) => ({
        ...h,
        visible: h.id === 'compass' || h.id === 'zoomBtn',
      })),
      selectedPackIds: ['pack-prism-vibrant'],
    },
    {
      id: 'profile-survival',
      name: 'Survival',
      description: 'Balanced everyday setup with coordinates, armor, compass, and zoom.',
      isBuiltIn: true,
      updatedAt: now,
      modules: survivalModules,
      visuals: { ...DEFAULT_VISUALS, preset: 'natural', saturation: 106, contrast: 104, brightness: 102, temperature: 0, bloomGlow: 12 },
      zoom: { ...DEFAULT_ZOOM, zoomLevel: 2.8 },
      entityHighlight: { ...DEFAULT_ENTITY_HIGHLIGHT },
      crosshair: { ...DEFAULT_CROSSHAIR, style: 'classic', color: '#e2e8f0' },
      performance: { ...DEFAULT_PERFORMANCE, preset: 'balanced' },
      hudElements: createDefaultHudElements().map((h) => ({
        ...h,
        visible: h.id === 'coords' || h.id === 'compass' || h.id === 'armor' || h.id === 'zoomBtn',
      })),
      selectedPackIds: ['pack-prism-crosshair'],
    },
    {
      id: 'profile-creative',
      name: 'Creative',
      description: 'Clean minimal canvas with bright block outlines and cinematic lighting.',
      isBuiltIn: true,
      updatedAt: now,
      modules: creativeModules,
      visuals: {
        ...DEFAULT_VISUALS,
        preset: 'cinematic',
        saturation: 112,
        contrast: 122,
        brightness: 98,
        temperature: 14,
        bloomGlow: 42,
      },
      zoom: { ...DEFAULT_ZOOM, zoomLevel: 4.0 },
      entityHighlight: { ...DEFAULT_ENTITY_HIGHLIGHT },
      crosshair: { ...DEFAULT_CROSSHAIR, style: 'ring', color: '#a78bfa' },
      performance: { preset: 'enhanced_visuals', ...PERFORMANCE_PRESET_CONFIG.enhanced_visuals },
      hudElements: createDefaultHudElements().map((h) => ({
        ...h,
        visible: h.id === 'zoomBtn',
      })),
      selectedPackIds: ['pack-prism-vibrant'],
    },
  ];
}

export function createInitialWorkspaceState(): PrismWorkspaceState {
  const profiles = createDefaultProfiles();
  return {
    version: 1,
    activeProfileId: profiles[0].id,
    profiles,
    packs: createStarterPacks(),
    settings: { ...DEFAULT_SETTINGS },
    lastLaunchTimestamp: null,
  };
}
