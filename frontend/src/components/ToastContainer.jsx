import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';

const STYLE_MAP = {
  success: {
    accent: 'border-l-emerald-600',
    icon: CheckCircle2,
    iconColor: 'text-emerald-600',
  },
  error: {
    accent: 'border-l-red-600',
    icon: AlertCircle,
    iconColor: 'text-red-600',
  },
  info: {
    accent: 'border-l-blue-600',
    icon: Info,
    iconColor: 'text-blue-600',
  },
};

export default function ToastContainer({ toasts, onDismiss }) {
  const { t } = useI18n();
  if (!toasts.length) return null;

  return (
    <div className="fixed right-5 bottom-5 z-50 flex w-full max-w-sm flex-col gap-2">
      {toasts.map((toast) => {
        const cfg = STYLE_MAP[toast.type] || STYLE_MAP.info;
        const Icon = cfg.icon;
        return (
          <div
            key={toast.id}
            role="alert"
            className={`flex items-start gap-2.5 rounded-lg border border-zinc-200 border-l-2 bg-white p-3.5 shadow-sm ${cfg.accent}`}
          >
            <Icon
              strokeWidth={1.75}
              className={`mt-0.5 h-4 w-4 shrink-0 ${cfg.iconColor}`}
            />
            <div className="min-w-0 flex-1">
              {toast.title && (
                <p className="text-xs font-semibold text-zinc-950">
                  {toast.title}
                </p>
              )}
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-600">
                {toast.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded-md p-0.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
              aria-label={t('modals.toast.closeAria')}
            >
              <X strokeWidth={1.75} className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
