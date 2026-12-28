import { useState } from 'react';
import {
  Blocks,
  Gauge,
  HardDrive,
  Home,
  Layers,
  LayoutGrid,
  Menu,
  Package,
  Play,
  Settings,
  Sparkles,
  UserCircle2,
  X,
} from 'lucide-react';
import type { NavSection } from '../types/prism';
import { PrismLogo } from './PrismLogo';

interface SidebarNavProps {
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  onOpenLaunch: () => void;
  activeProfileName: string;
  enabledModuleCount: number;
}

const NAV_ITEMS: { id: NavSection; label: string; shortLabel: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', shortLabel: 'Home', icon: Home },
  { id: 'instance', label: 'PRISM Instance', shortLabel: 'Instance', icon: HardDrive },
  { id: 'modules', label: 'Modules', shortLabel: 'Modules', icon: Blocks },
  { id: 'visuals', label: 'Visuals', shortLabel: 'Visuals', icon: Sparkles },
  { id: 'performance', label: 'Performance', shortLabel: 'Perf', icon: Gauge },
  { id: 'hud', label: 'HUD Editor', shortLabel: 'HUD', icon: LayoutGrid },
  { id: 'packs', label: 'Resource Packs', shortLabel: 'Packs', icon: Package },
  { id: 'profiles', label: 'Profiles', shortLabel: 'Profiles', icon: Layers },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

export function SidebarNav({
  activeSection,
  onSelect,
  onOpenLaunch,
  activeProfileName,
  enabledModuleCount,
}: SidebarNavProps) {
  const [moreOpen, setMoreOpen] = useState(false);

  const primaryMobile = NAV_ITEMS.slice(0, 4); // Home, Instance, Modules, Visuals
  const overflowItems = NAV_ITEMS.slice(4); // Performance, HUD, Packs, Profiles, Settings
  const isOverflowActive = overflowItems.some((item) => item.id === activeSection);

  const handleSelect = (section: NavSection) => {
    onSelect(section);
    setMoreOpen(false);
  };

  return (
    <>
      {/* Desktop & large tablet persistent sidebar */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 z-30 w-64 flex-col border-r border-white/[0.08] bg-[#0B0E16]/95 backdrop-blur-xl px-4 py-5">
        <div className="flex items-center gap-3 px-2 mb-6">
          <PrismLogo className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="font-display text-lg font-bold tracking-tight text-white leading-none whitespace-nowrap">
              PRISM CLIENT
            </div>
            <div className="text-[11px] text-slate-400 mt-1 whitespace-nowrap">
              Bedrock Mobile Companion
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--prism-accent)] ${
                  active
                    ? 'text-white bg-white/[0.08] border border-white/[0.12]'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <Icon
                  className="w-4 h-4 shrink-0"
                  style={active ? { color: 'var(--prism-accent)' } : undefined}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-4 pt-4 border-t border-white/[0.08] space-y-3">
          <div className="px-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <UserCircle2 className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="text-xs font-medium text-slate-200 truncate">
                {activeProfileName}
              </span>
            </div>
            <span className="text-xs text-slate-400 font-mono tabular-nums shrink-0">
              {enabledModuleCount} on
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenLaunch}
            className="w-full h-11 rounded-xl prism-gradient-btn font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span>Launch PRISM</span>
          </button>
        </div>
      </aside>

      {/* Mobile compact bottom navigation bar (<= 64px height to respect 15% sticky cap) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-white/[0.1] bg-[#0B0E16]/95 backdrop-blur-xl pb-safe"
      >
        <div className="grid grid-cols-5 h-15 items-center px-1">
          {primaryMobile.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`flex flex-col items-center justify-center h-12 rounded-xl transition-colors cursor-pointer ${
                  active ? 'text-[var(--prism-accent)]' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium mt-0.5 whitespace-nowrap">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="More sections"
            aria-expanded={moreOpen}
            className={`flex flex-col items-center justify-center h-12 rounded-xl transition-colors cursor-pointer ${
              isOverflowActive || moreOpen
                ? 'text-[var(--prism-accent)]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Menu className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5 whitespace-nowrap">More</span>
          </button>
        </div>
      </nav>

      {/* Mobile More Drawer */}
      {moreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/65 backdrop-blur-sm"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-[#0F131C] border-t border-white/[0.12] p-5 pb-safe space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <PrismLogo className="w-7 h-7" />
                <span className="font-display font-semibold text-base text-white">
                  PRISM Menu
                </span>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMoreOpen(false)}
                className="w-11 h-11 flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {overflowItems.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`flex items-center gap-2.5 px-3.5 h-12 rounded-xl text-sm font-medium border cursor-pointer ${
                      active
                        ? 'bg-white/[0.08] border-[var(--prism-accent-border)] text-white'
                        : 'bg-white/[0.03] border-white/[0.08] text-slate-300'
                    }`}
                  >
                    <Icon
                      className="w-4 h-4 shrink-0"
                      style={active ? { color: 'var(--prism-accent)' } : undefined}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onOpenLaunch();
              }}
              className="w-full h-12 rounded-xl prism-gradient-btn font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Launch Minecraft</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
