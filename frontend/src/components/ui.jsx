import React from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';

const BUTTON_VARIANTS = {
  primary:
    'bg-zinc-900 text-white hover:bg-zinc-800 border border-zinc-900',
  secondary:
    'bg-white text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950 border border-zinc-200',
  danger:
    'bg-red-600 text-white hover:bg-red-700 border border-red-600',
  ghost:
    'bg-transparent text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 border border-transparent',
};

const BUTTON_SIZES = {
  sm: 'h-7 px-2.5 text-xs',
  md: 'h-8 px-3 text-xs',
  lg: 'h-9 px-3.5 text-sm',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary
      } ${BUTTON_SIZES[size] || BUTTON_SIZES.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({ className = '', children }) {
  return (
    <div
      className={`rounded-lg border border-zinc-200 bg-white ${className}`}
    >
      {children}
    </div>
  );
}

export function SectionHeader({ title, subtitle, action, className = '' }) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 ${className}`}
    >
      <div>
        <h2 className="text-sm font-semibold tracking-tight text-zinc-950">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p>
        )}
      </div>
      {action && <div className="flex items-center gap-2">{action}</div>}
    </div>
  );
}

export function Modal({
  isOpen,
  title,
  subtitle,
  onClose,
  maxWidth = 'max-w-xl',
  children,
}) {
  const { t } = useI18n();
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/35 p-4">
      <div
        className={`max-h-[90vh] w-full overflow-y-auto rounded-lg border border-zinc-200 bg-white shadow-sm ${maxWidth}`}
      >
        <div className="flex items-start justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold tracking-tight text-zinc-950">
              {title}
            </h3>
            {subtitle && (
              <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
            aria-label={t('common.close')}
          >
            <X strokeWidth={1.75} className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const INPUT_CLASS =
  'h-9 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-950 outline-none transition-colors placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900';
