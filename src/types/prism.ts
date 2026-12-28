export type NavSection =
  | 'home'
  | 'instance'
  | 'modules'
  | 'visuals'
  | 'performance'
  | 'hud'
  | 'packs'
  | 'profiles'
  | 'settings';

export type ModuleCategory = 'combat' | 'visual' | 'performance' | 'hud';

export type CompatibilityLevel = 'supported' | 'experimental' | 'restricted';

export type AccentTheme = 'cyan' | 'violet' | 'electric' | 'emerald';

export type VisualPresetId =
  | 'prism_vibrant'
  | 'ultra_color'
  | 'natural'
  | 'cinematic'
  | 'performance'
  | 'custom';

export type PerformancePresetId =
  | 'max_performance'
  | 'balanced'
  | 'enhanced_visuals'
  | 'custom';

export type CrosshairStyle = 'classic' | 'dot' | 'ring' | 'brackets' | 'prism';

export interface ModuleConfigOption {
  key: string;
  label: string;
  type: 'slider' | 'toggle' | 'select' | 'color';
  value: number | boolean | string;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: { value: string; label: string }[];
  description?: string;
}

export interface ClientModule {
  id: string;
  name: string;
  description: string;
  category: ModuleCategory;
  icon: string;
  enabled: boolean;
  compatibility: CompatibilityLevel;
  compatibilityNote: string;
  minBedrockVersion: string;
  mechanism: string;
  settings: ModuleConfigOption[];
}

export interface VisualConfig {
  preset: VisualPresetId;
  saturation: number; // 50..180 (%)
  contrast: number; // 70..150 (%)
  brightness: number; // 70..140 (%)
  temperature: number; // -30..30 (cool to warm)
  bloomGlow: number; // 0..100 (%)
  fogReduction: boolean;
  vibrantPackEnabled: boolean;
}

export interface ZoomConfig {
  enabled: boolean;
  zoomLevel: number; // 2.0..50.0
  transitionMs: number; // 80..450
  sensitivityScale: number; // 0.1..1.5
  holdMode: 'hold' | 'toggle';
  showMobileButton: boolean;
  buttonCorner: 'bottom-right' | 'bottom-left' | 'top-right';
}

export interface EntityHighlightConfig {
  enabled: boolean;
  allowInMultiplayer: boolean; // Always defaults to false; private/server-authorized only
  intensity: number; // 10..100 (%)
  hostileColor: string;
  passiveColor: string;
  itemColor: string;
  showHostile: boolean;
  showPassive: boolean;
  showItems: boolean;
}

export interface CrosshairConfig {
  style: CrosshairStyle;
  color: string;
  size: number; // 8..32 px
  thickness: number; // 1..4 px
  gap: number; // 0..12 px
  opacity: number; // 20..100 (%)
  centerDot: boolean;
}

export interface PerformanceConfig {
  preset: PerformancePresetId;
  reduceParticles: boolean;
  reduceAnimations: boolean;
  simplifyWater: boolean;
  disableWeatherOverlay: boolean;
  chunkDistanceTarget: number; // 4..16
  entityShadowReduction: boolean;
}

export type HudElementId =
  | 'fps'
  | 'cps'
  | 'timer'
  | 'keystrokes'
  | 'compass'
  | 'armor'
  | 'coords'
  | 'zoomBtn';

export interface HudElementState {
  id: HudElementId;
  label: string;
  visible: boolean;
  x: number; // percentage 0..95
  y: number; // percentage 0..92
  scale: number; // 0.6..1.5
  opacity: number; // 25..100
  showBackground: boolean;
}

export interface PackManifestSummary {
  name: string;
  description: string;
  uuid: string;
  version: [number, number, number];
  minEngineVersion: [number, number, number];
  formatVersion: number;
  moduleTypes: string[];
  fileCount: number;
  totalBytes: number;
  sampleFiles: string[];
  compatibility: CompatibilityLevel;
  compatibilityNotes: string[];
  iconDataUrl?: string;
}

export interface StagedPack {
  id: string;
  name: string;
  fileName: string;
  extension: 'mcpack' | 'mcaddon';
  source: 'builtin' | 'imported';
  category: 'visual' | 'performance' | 'utility' | 'hud' | 'addon';
  description: string;
  version: string;
  minBedrockVersion: string;
  sizeBytes: number;
  createdAt: string;
  enabledInWorkspace: boolean;
  compatibility: CompatibilityLevel;
  manifest?: PackManifestSummary;
  builderType?: 'vibrant' | 'performance' | 'crosshair' | 'highlight';
}

export interface ClientProfile {
  id: string;
  name: string;
  description: string;
  isBuiltIn: boolean;
  updatedAt: string;
  modules: ClientModule[];
  visuals: VisualConfig;
  zoom: ZoomConfig;
  entityHighlight: EntityHighlightConfig;
  crosshair: CrosshairConfig;
  performance: PerformanceConfig;
  hudElements: HudElementState[];
  selectedPackIds: string[];
}

export interface AppSettings {
  accentTheme: AccentTheme;
  targetBedrockVersion: string;
  reducedMotion: boolean;
  showCompatibilityNotes: boolean;
  confirmBeforePackExport: boolean;
  preferredLaunchMode: 'official' | 'work_profile';
  snapHudToGrid: boolean;
  notificationsEnabled: boolean;
}

export interface PrismWorkspaceState {
  version: number;
  activeProfileId: string;
  profiles: ClientProfile[];
  packs: StagedPack[];
  settings: AppSettings;
  lastLaunchTimestamp: string | null;
}
