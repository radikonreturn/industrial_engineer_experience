import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import LOCALE_DICTIONARY from './locales/index.js';
import {
  DEFAULT_LANG,
  LANG_STORAGE_KEY,
  formatLocalizedDate,
  formatLocalizedNumber,
  getLocale,
  normalizeLang,
  translate,
} from './translate.js';

const I18nContext = createContext({
  lang: DEFAULT_LANG,
  setLang: () => {},
  t: (key) => key,
  locale: getLocale(DEFAULT_LANG),
  formatNumber: (val, decimals = 2) =>
    formatLocalizedNumber(DEFAULT_LANG, val, decimals),
  formatDate: (val, options) => formatLocalizedDate(DEFAULT_LANG, val, options),
});

function readStoredLang() {
  try {
    const stored = window.localStorage.getItem(LANG_STORAGE_KEY);
    return stored ? normalizeLang(stored) : DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG;
  }
}

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(() => readStoredLang());

  useEffect(() => {
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors in restricted environments
    }
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const setLang = useCallback((nextLang) => {
    setLangState(normalizeLang(nextLang));
  }, []);

  const t = useCallback(
    (key, vars) => translate(LOCALE_DICTIONARY, lang, key, vars),
    [lang]
  );

  const locale = useMemo(() => getLocale(lang), [lang]);

  const formatNumber = useCallback(
    (val, decimals = 2) => formatLocalizedNumber(lang, val, decimals),
    [lang]
  );

  const formatDate = useCallback(
    (val, options) => formatLocalizedDate(lang, val, options),
    [lang]
  );

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t,
      locale,
      formatNumber,
      formatDate,
    }),
    [lang, setLang, t, locale, formatNumber, formatDate]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
