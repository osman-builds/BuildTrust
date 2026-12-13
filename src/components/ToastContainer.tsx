import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-20 md:bottom-5 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const iconMap = {
          success: <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" strokeWidth={1.75} />,
          error: <AlertCircle className="h-5 w-5 text-red-600 shrink-0" strokeWidth={1.75} />,
          warning: <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" strokeWidth={1.75} />,
          info: <Info className="h-5 w-5 text-sky-600 shrink-0" strokeWidth={1.75} />,
        };
        const borderMap = {
          success: 'border-emerald-200 bg-white',
          error: 'border-red-200 bg-white',
          warning: 'border-amber-200 bg-white',
          info: 'border-sky-200 bg-white',
        };

        const itemClassName = `flex items-start gap-3 rounded-xl border p-3.5 shadow-lg ring-1 ring-slate-900/5 ${borderMap[t.type]}`;
        const body = (
          <>
            {iconMap[t.type]}
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-slate-900">{t.title}</div>
              {t.detail && <div className="mt-0.5 text-xs text-slate-600 break-words">{t.detail}</div>}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </>
        );

        if (t.type === 'error') {
          return (
            <div key={t.id} role="alert" className={itemClassName}>
              {body}
            </div>
          );
        }

        return (
          <output key={t.id} className={itemClassName}>
            {body}
          </output>
        );
      })}
    </div>
  );
};
