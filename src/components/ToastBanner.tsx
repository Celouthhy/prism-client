import { CheckCircle2, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}

export function ToastBanner({
  toast,
  onDismiss,
}: {
  toast: ToastMessage | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;

  const border =
    toast.tone === 'error'
      ? 'border-rose-500/40'
      : toast.tone === 'success'
        ? 'border-emerald-500/35'
        : 'border-white/[0.14]';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-50 max-w-sm rounded-xl bg-[#0F1420]/95 backdrop-blur-xl border ${border} px-4 py-3 flex items-center gap-3`}
    >
      {toast.tone === 'success' ? (
        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
      ) : (
        <Info
          className={`w-4 h-4 shrink-0 ${
            toast.tone === 'error' ? 'text-rose-400' : 'text-[var(--prism-accent)]'
          }`}
        />
      )}
      <span className="text-xs sm:text-sm text-slate-100 leading-snug">{toast.text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="text-slate-400 hover:text-white cursor-pointer p-1 shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
