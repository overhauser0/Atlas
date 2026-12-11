'use client';
import { useState, useCallback, createContext, useContext } from 'react';
import { X } from 'lucide-react';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface Toast {
  id: string;
  message: string;
  type: 'info' | 'alert';
  url?: string;
  action?: ToastAction;
}

const ToastContext = createContext<{
  addToast: (
    msg: string,
    type?: 'info' | 'alert',
    action?: ToastAction,
  ) => void;
}>({ addToast: () => {} });

export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (
      message: string,
      type: 'info' | 'alert' = 'info',
      action?: ToastAction,
    ) => {
      const id = Math.random().toString(36).substring(7);
      setToasts((prev) => [...prev, { id, message, type, action }]);
      setTimeout(
        () => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        },
        action ? 7000 : 5000,
      );
    },
    [],
  );

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div className="fixed top-6 left-1/2 -translate-x-1/2 z-100 flex flex-col gap-3 w-full max-w-sm px-4">
        {toasts.map((t) => (
          <div
            key={t.id}
            onClick={() =>
              t.url && window.open(t.url, '_blank', 'noopener,noreferrer')
            }
            className={`noir-glass p-4 rounded-2xl border flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-4 duration-300 ${
              t.url ? 'cursor-pointer hover:border-white/30' : ''
            } ${
              t.type === 'alert'
                ? 'border-red-500/50 shadow-[0_0_20px_rgba(239,68,68,0.2)]'
                : 'border-white/10'
            }`}
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.82)' }}
          >
            <span className="text-sm font-medium text-white leading-snug">
              {t.message}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {t.action && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    t.action?.onClick();
                    dismissToast(t.id);
                  }}
                  className="rounded-lg border border-violet-400/40 bg-violet-500/20 px-2.5 py-1 text-xs font-semibold text-violet-200 transition-colors hover:bg-violet-500/35 hover:text-white"
                >
                  {t.action.label}
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  dismissToast(t.id);
                }}
                className="text-gray-500 hover:text-white"
                aria-label="Close notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
