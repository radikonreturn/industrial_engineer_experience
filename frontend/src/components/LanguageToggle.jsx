import React from 'react';
import { useI18n } from '../i18n/I18nProvider';

export default function LanguageToggle({ className = '' }) {
  const { lang, setLang, t } = useI18n();

  return (
    <div
      role="group"
      aria-label={t('common.switchLanguage')}
      className={`inline-flex h-7 items-center rounded-md border border-zinc-200 bg-zinc-50 p-0.5 ${className}`}
    >
      <button
        type="button"
        onClick={() => setLang('tr')}
        aria-pressed={lang === 'tr'}
        className={`inline-flex h-6 items-center justify-center rounded-[4px] px-2 font-mono text-[11px] font-medium transition-colors ${
          lang === 'tr'
            ? 'bg-zinc-900 text-white'
            : 'text-zinc-600 hover:text-zinc-950'
        }`}
      >
        TR
      </button>
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        className={`inline-flex h-6 items-center justify-center rounded-[4px] px-2 font-mono text-[11px] font-medium transition-colors ${
          lang === 'en'
            ? 'bg-zinc-900 text-white'
            : 'text-zinc-600 hover:text-zinc-950'
        }`}
      >
        EN
      </button>
    </div>
  );
}
