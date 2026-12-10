import { X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  title: string;
  description: string;
  tone: 'success' | 'info' | 'warning';
  ticker?: string;
}

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
  onSelectTicker?: (ticker: string) => void;
  onOpenAlerts?: () => void;
}

export function ToastStack({
  toasts,
  onDismiss,
  onSelectTicker,
  onOpenAlerts,
}: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const isClickable = Boolean(toast.ticker && onSelectTicker) || Boolean(onOpenAlerts && toast.tone === 'success');
        return (
          <div
            key={toast.id}
            className="pointer-events-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] shadow-lg p-3.5 flex items-start justify-between gap-3 transition-all duration-150"
          >
            <div
              className={`min-w-0 flex-1 ${isClickable ? 'cursor-pointer' : ''}`}
              onClick={() => {
                if (toast.ticker && onSelectTicker) {
                  onSelectTicker(toast.ticker);
                  onDismiss(toast.id);
                } else if (onOpenAlerts && toast.tone === 'success') {
                  onOpenAlerts();
                  onDismiss(toast.id);
                }
              }}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <span>{toast.title}</span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                {toast.description}
              </p>
              {toast.ticker && (
                <p className="mt-1 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                  Cliquer pour voir les détails de {toast.ticker}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Fermer la notification"
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5 shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
