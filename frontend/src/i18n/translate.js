/**
 * Pure translation and formatting helpers (framework-agnostic ESM for browser & Node).
 */

export const DEFAULT_LANG = 'tr';
export const SUPPORTED_LANGS = ['tr', 'en'];
export const LANG_STORAGE_KEY = 'factory_simulator_lang';

export function normalizeLang(rawLang) {
  const clean = typeof rawLang === 'string' ? rawLang.trim().toLowerCase() : '';
  return SUPPORTED_LANGS.includes(clean) ? clean : DEFAULT_LANG;
}

export function getLocale(lang) {
  return normalizeLang(lang) === 'en' ? 'en-US' : 'tr-TR';
}

function resolvePath(obj, dottedKey) {
  if (!obj || typeof dottedKey !== 'string') return undefined;
  const parts = dottedKey.split('.');
  let cur = obj;
  for (const part of parts) {
    if (cur == null || typeof cur !== 'object' || !(part in cur)) {
      return undefined;
    }
    cur = cur[part];
  }
  return cur;
}

export function translate(dict, lang, key, vars) {
  const safeLang = normalizeLang(lang);
  let text = resolvePath(dict?.[safeLang], key);
  if (text === undefined && safeLang !== DEFAULT_LANG) {
    text = resolvePath(dict?.[DEFAULT_LANG], key);
  }
  if (typeof text !== 'string') {
    return key;
  }
  if (!vars || typeof vars !== 'object') {
    return text;
  }
  return text.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, varName) => {
    if (Object.prototype.hasOwnProperty.call(vars, varName) && vars[varName] != null) {
      return String(vars[varName]);
    }
    return match;
  });
}

export function formatLocalizedNumber(lang, val, decimals = 2) {
  const num = Number(val);
  if (!Number.isFinite(num)) return String(val ?? '0');
  return num.toLocaleString(getLocale(lang), {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

export function formatLocalizedDate(lang, val, options) {
  if (!val) return '-';
  const date = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(date.getTime())) return String(val);
  return date.toLocaleDateString(getLocale(lang), options);
}
