'use client';
import { useState, useCallback, createContext, useContext } from 'react';
import {
  AlarmClock,
  AlertTriangle,
  Coffee,
  FileText,
  Monitor,
  Smartphone,
  Sun,
  X,
} from 'lucide-react';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export type ToastIcon =
  | 'alert'
  | 'alarm'
  | 'coffee'
  | 'document'
  | 'monitor'
  | 'smartphone'
  | 'sun';

export interface ToastOptions {
  action?: ToastAction;
  icon?: ToastIcon;
}

export type ToastAddFn = (
  msg: string,
  type?: 'info' | 'alert',
  actionOrOptions?: ToastAction | ToastOptions,
) => void;

interface Toast {
  id: string;
  message: string;
  type: 'info' | 'alert';
  action?: ToastAction;
  icon?: ToastIcon;
}

const isToastAction = (
  value: ToastAction | ToastOptions | undefined,
): value is ToastAction => {
  return Boolean(value && 'onClick' in value && typeof value.onClick === 'function');
};

function renderToastIcon(icon: ToastIcon | undefined, type: 'info' | 'alert') {
  const effectiveIcon = icon ?? (type === 'alert' ? 'alert' : undefined);
  switch (effectiveIcon) {
    case 'alert':
      return (
        <AlertTriangle
          className="h-4 w-4 shrink-0 text-status-danger"
          aria-hidden="true"
        />
      );
    case 'alarm':
      return (
        <AlarmClock
          className="h-4 w-4 shrink-0 text-status-danger"
          aria-hidden="true"
        />
      );
    case 'coffee':
      return (
        <Coffee className="h-4 w-4 shrink-0 text-neon" aria-hidden="true" />
      );
    case 'document':
      return (
        <FileText className="h-4 w-4 shrink-0 text-neon" aria-hidden="true" />
      );
    case 'monitor':
      return (
        <Monitor className="h-4 w-4 shrink-0 text-neon" aria-hidden="true" />
      );
    case 'smartphone':
      return (
        <Smartphone className="h-4 w-4 shrink-0 text-neon" aria-hidden="true" />
      );
    case 'sun':
      return (
        <Sun
          className="h-4 w-4 shrink-0 text-status-warning"
          aria-hidden="true"
        />
      );
    default:
      return null;
  }
}

const ToastContext = createContext<{
  addToast: ToastAddFn;
}>({ addToast: () => {} });

export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback<ToastAddFn>(
    (message, type = 'info', actionOrOptions) => {
      const action = isToastAction(actionOrOptions)
        ? actionOrOptions
        : actionOrOptions?.action;
      const icon = isToastAction(actionOrOptions)
        ? undefined
        : actionOrOptions?.icon;

      const id = Math.random().toString(36).substring(7);
      setToasts((prev) => [...prev, { id, message, type, action, icon }]);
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
      <div
        aria-live="polite"
        className="fixed top-6 left-1/2 -translate-x-1/2 z-100 flex flex-col gap-3 w-full max-w-sm px-4"
      >
        {toasts.map((t) => {
          const iconNode = renderToastIcon(t.icon, t.type);
          return (
            <div
              key={t.id}
              role={t.type === 'alert' ? 'alert' : 'status'}
              className={`noir-subglass p-4 rounded-2xl border flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-4 duration-300 ${
                t.type === 'alert'
                  ? 'border-red-500/50 shadow-[0_0_20px_rgba(239,68,68,0.2)]'
                  : 'border-line'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {iconNode}
                <span className="text-sm font-medium text-fg leading-snug">
                  {t.message}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {t.action && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      t.action?.onClick();
                      dismissToast(t.id);
                    }}
                    className="rounded-lg border border-violet-400/40 bg-violet-500/15 px-2.5 py-1 text-xs font-semibold text-status-violet transition-colors hover:bg-violet-500/25 hover:text-fg"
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
                  className="text-fg-subtle hover:text-fg"
                  aria-label="Close notification"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
