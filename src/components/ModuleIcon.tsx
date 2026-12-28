import {
  Activity,
  Box,
  Compass,
  Crosshair,
  Flame,
  Gauge,
  Keyboard,
  Moon,
  MousePointerClick,
  Scan,
  Search,
  Shield,
  SlidersHorizontal,
  Sun,
  Wind,
  Zap,
} from 'lucide-react';

export function ModuleIcon({ name, className = 'w-4 h-4' }: { name: string; className?: string }) {
  switch (name) {
    case 'search':
      return <Search className={className} />;
    case 'scan':
      return <Scan className={className} />;
    case 'crosshair':
      return <Crosshair className={className} />;
    case 'sliders':
      return <SlidersHorizontal className={className} />;
    case 'sun':
      return <Sun className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'box':
      return <Box className={className} />;
    case 'moon':
      return <Moon className={className} />;
    case 'wind':
      return <Wind className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'gauge':
      return <Gauge className={className} />;
    case 'activity':
      return <Activity className={className} />;
    case 'pointer':
      return <MousePointerClick className={className} />;
    case 'keyboard':
      return <Keyboard className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'shield':
      return <Shield className={className} />;
    default:
      return <Box className={className} />;
  }
}
