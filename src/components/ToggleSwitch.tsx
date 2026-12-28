interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}

export function ToggleSwitch({ checked, onChange, label }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className="relative inline-flex h-11 w-12 items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--prism-accent)] cursor-pointer shrink-0"
    >
      <span
        className="relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 border"
        style={{
          backgroundColor: checked ? 'var(--prism-accent)' : 'rgba(255,255,255,0.08)',
          borderColor: checked ? 'transparent' : 'rgba(255,255,255,0.14)',
        }}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full transition-transform duration-200 ${
            checked ? 'translate-x-[22px] bg-[#060911]' : 'translate-x-[3px] bg-slate-300'
          }`}
        />
      </span>
    </button>
  );
}
