import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { ClientModule, ModuleCategory } from '../../types/prism';
import { ModuleCard } from '../ModuleCard';

interface ModulesViewProps {
  modules: ClientModule[];
  targetBedrockVersion: string;
  onToggle: (id: string, enabled: boolean) => void;
  onConfigure: (mod: ClientModule) => void;
  onBulkSet: (category: ModuleCategory | 'all', enabled: boolean) => void;
}

const CATEGORIES: { id: 'all' | ModuleCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'combat', label: 'Combat / Utility' },
  { id: 'visual', label: 'Visual' },
  { id: 'performance', label: 'Performance' },
  { id: 'hud', label: 'HUD' },
];

export function ModulesView({
  modules,
  targetBedrockVersion,
  onToggle,
  onConfigure,
  onBulkSet,
}: ModulesViewProps) {
  const [category, setCategory] = useState<'all' | ModuleCategory>('all');
  const [query, setQuery] = useState('');
  const [onlyEnabled, setOnlyEnabled] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return modules.filter((m) => {
      if (category !== 'all' && m.category !== category) return false;
      if (onlyEnabled && !m.enabled) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [modules, category, query, onlyEnabled]);

  const activeCount = modules.filter((m) => m.enabled).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Modules
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {activeCount} of {modules.length} active · Each module lists its genuine Bedrock integration method.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search modules..."
            aria-label="Search modules"
            className="w-full h-11 pl-10 pr-9 rounded-xl bg-[#0F131C] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--prism-accent)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Category tabs + utility filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0F131C] border border-white/[0.08] overflow-x-auto">
          {CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-3.5 h-9 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-white/[0.1] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setOnlyEnabled((v) => !v)}
            className={`px-3.5 h-9 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              onlyEnabled
                ? 'bg-[var(--prism-accent-soft)] border-[var(--prism-accent-border)] text-white'
                : 'bg-[#0F131C] border-white/[0.08] text-slate-300 hover:text-white'
            }`}
          >
            Active only
          </button>
          <button
            type="button"
            onClick={() => onBulkSet(category, false)}
            className="px-3.5 h-9 rounded-lg text-xs font-medium bg-[#0F131C] border border-white/[0.08] text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
          >
            Disable shown
          </button>
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0F131C]/60 p-10 text-center space-y-3">
          <div className="font-display text-lg font-semibold text-white">No modules match</div>
          <p className="text-sm text-slate-400">
            Try clearing your search filter or switching back to all categories.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('all');
              setOnlyEnabled(false);
            }}
            className="h-10 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.12] text-sm font-medium text-white cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filtered.map((mod) => (
            <ModuleCard
              key={mod.id}
              module={mod}
              targetBedrockVersion={targetBedrockVersion}
              onToggle={onToggle}
              onConfigure={onConfigure}
            />
          ))}
        </div>
      )}
    </div>
  );
}
