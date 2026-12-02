import common from './common.js';
import status from './status.js';
import entry from './entry.js';
import textile from './textile.js';
import layout from './layout.js';
import modals from './modals.js';
import app from './app.js';
import dashboard from './dashboard.js';
import inventory from './inventory.js';
import boms from './boms.js';
import production from './production.js';
import purchasing from './purchasing.js';
import quality from './quality.js';
import maintenance from './maintenance.js';
import excel from './excel.js';
import scorecard from './scorecard.js';

const NAMESPACES = [
  common,
  status,
  entry,
  textile,
  layout,
  modals,
  app,
  dashboard,
  inventory,
  boms,
  production,
  purchasing,
  quality,
  maintenance,
  excel,
  scorecard,
];

function mergeLang(langKey) {
  const merged = {};
  for (const ns of NAMESPACES) {
    const chunk = ns?.[langKey];
    if (chunk && typeof chunk === 'object') {
      Object.assign(merged, chunk);
    }
  }
  return merged;
}

export const LOCALE_DICTIONARY = {
  tr: mergeLang('tr'),
  en: mergeLang('en'),
};

export default LOCALE_DICTIONARY;
