/**
 * Zero-dependency Node verification suite for Entry Screen & Bilingual i18n:
 * - Industry registry extensibility (Plastic & Textile)
 * - Username validation & trimming (returning localizable key)
 * - Lightweight user session persistence & industry switching
 * - URL routing (/ , /factory/plastic , /factory/textile)
 * - Full TR/EN i18n dictionary key parity, non-empty values, industry keys, & interpolation
 */

import assert from 'node:assert/strict';

// Minimal localStorage + window mock for Node test execution
const storage = new Map();
const historyLog = [];
const dispatchedEvents = [];

globalThis.window = {
  location: { pathname: '/' },
  localStorage: {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
  },
  history: {
    pushState: (_state, _title, url) => {
      window.location.pathname = url;
      historyLog.push({ method: 'pushState', url });
    },
    replaceState: (_state, _title, url) => {
      window.location.pathname = url;
      historyLog.push({ method: 'replaceState', url });
    },
  },
  dispatchEvent: (ev) => dispatchedEvents.push(ev),
};
globalThis.CustomEvent = class CustomEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.detail = init.detail;
  }
};

const { INDUSTRIES, getIndustryById, isValidIndustryId } = await import(
  '../src/config/industries.js'
);
const {
  validateUsername,
  loadUserSession,
  saveUserSession,
  updateSessionIndustry,
  clearUserSession,
} = await import('../src/utils/session.js');
const { parseRoute, buildFactoryRoute, navigateTo } = await import(
  '../src/utils/router.js'
);
const { default: LOCALE_DICTIONARY } = await import(
  '../src/i18n/locales/index.js'
);
const { translate, normalizeLang } = await import('../src/i18n/translate.js');

function flattenKeys(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      flattenKeys(v, path, out);
    } else {
      out[path] = v;
    }
  }
  return out;
}

// 1. Entry screen appears at '/'
assert.deepEqual(parseRoute('/'), {
  view: 'entry',
  industryId: null,
  pathname: '/',
});

// 2. Empty & whitespace usernames are rejected with localizable error key
for (const invalid of ['', '   ', '\t\n  ', null, undefined]) {
  const res = validateUsername(invalid);
  assert.equal(res.valid, false, `Expected invalid username for ${JSON.stringify(invalid)}`);
  assert.equal(res.error, 'entry.usernameRequired');
}

// 3. Valid username is accepted and trimmed
const validRes = validateUsername('  muhendis_01  ');
assert.equal(validRes.valid, true);
assert.equal(validRes.value, 'muhendis_01');
assert.equal(validRes.error, '');

// 4. Industry registry contains Plastic and Textile (both selectable with translation keys)
assert.ok(INDUSTRIES.length >= 2);
assert.equal(isValidIndustryId('plastic'), true);
assert.equal(isValidIndustryId('textile'), true);

const plastic = getIndustryById('plastic');
const textile = getIndustryById('textile');
assert.equal(plastic.route, '/factory/plastic');
assert.equal(textile.route, '/factory/textile');
assert.equal(translate(LOCALE_DICTIONARY, 'en', plastic.nameKey), 'Plastic');
assert.equal(translate(LOCALE_DICTIONARY, 'en', textile.nameKey), 'Textile');
assert.equal(translate(LOCALE_DICTIONARY, 'tr', plastic.nameKey), 'Plastik');
assert.equal(translate(LOCALE_DICTIONARY, 'tr', textile.nameKey), 'Tekstil');

// 5. Session creation & routing to /factory/plastic
clearUserSession();
assert.equal(loadUserSession(), null);

const session1 = saveUserSession({
  username: '  abdul_ie  ',
  selectedIndustry: 'plastic',
});
assert.equal(session1.username, 'abdul_ie');
assert.equal(session1.selectedIndustry, 'plastic');
assert.ok(session1.createdAt);

navigateTo(buildFactoryRoute('plastic'));
assert.equal(window.location.pathname, '/factory/plastic');
assert.deepEqual(parseRoute(window.location.pathname), {
  view: 'factory',
  industryId: 'plastic',
  pathname: '/factory/plastic',
});

// 6. Returning to Entry Screen & switching to /factory/textile preserves username & createdAt
navigateTo('/');
assert.equal(parseRoute(window.location.pathname).view, 'entry');

const session2 = updateSessionIndustry('textile');
assert.equal(session2.username, 'abdul_ie');
assert.equal(session2.selectedIndustry, 'textile');
assert.equal(session2.createdAt, session1.createdAt);

navigateTo(buildFactoryRoute('textile'));
assert.equal(window.location.pathname, '/factory/textile');
assert.deepEqual(parseRoute(window.location.pathname), {
  view: 'factory',
  industryId: 'textile',
  pathname: '/factory/textile',
});

// 7. Unknown route safely falls back to entry
assert.equal(parseRoute('/factory/nonexistent').view, 'entry');

// 8. i18n Dictionary Verification: TR & EN exact flattened key parity & non-empty values
const trFlat = flattenKeys(LOCALE_DICTIONARY.tr);
const enFlat = flattenKeys(LOCALE_DICTIONARY.en);
const trKeys = Object.keys(trFlat).sort();
const enKeys = Object.keys(enFlat).sort();

const missingInEn = trKeys.filter((k) => !(k in enFlat));
const missingInTr = enKeys.filter((k) => !(k in trFlat));

if (missingInEn.length > 0 || missingInTr.length > 0) {
  console.error('Missing in EN:', missingInEn);
  console.error('Missing in TR:', missingInTr);
}
assert.equal(missingInEn.length, 0, `Keys missing in EN: ${missingInEn.join(', ')}`);
assert.equal(missingInTr.length, 0, `Keys missing in TR: ${missingInTr.join(', ')}`);

for (const key of trKeys) {
  assert.equal(typeof trFlat[key], 'string', `tr.${key} must be a string`);
  assert.ok(trFlat[key].trim().length > 0, `tr.${key} must not be empty`);
  assert.equal(typeof enFlat[key], 'string', `en.${key} must be a string`);
  assert.ok(enFlat[key].trim().length > 0, `en.${key} must not be empty`);
}

// 9. Every industry key (nameKey, descriptionKey, specKeys) exists in both TR and EN
for (const ind of INDUSTRIES) {
  const keysToCheck = [ind.nameKey, ind.descriptionKey, ...(ind.specKeys || [])];
  for (const key of keysToCheck) {
    assert.ok(key in trFlat, `Industry key missing in TR: ${key}`);
    assert.ok(key in enFlat, `Industry key missing in EN: ${key}`);
  }
}

// 10. Translation helper interpolation & fallback checks
assert.equal(normalizeLang('en'), 'en');
assert.equal(normalizeLang('invalid'), 'tr');
assert.equal(
  translate(LOCALE_DICTIONARY, 'tr', 'entry.usernameRequired'),
  trFlat['entry.usernameRequired']
);
assert.equal(
  translate(LOCALE_DICTIONARY, 'en', 'entry.usernameRequired'),
  enFlat['entry.usernameRequired']
);
assert.equal(
  translate({ tr: { sample: 'Gün {cur} / {max}' }, en: { sample: 'Day {cur} / {max}' } }, 'en', 'sample', {
    cur: 3,
    max: 10,
  }),
  'Day 3 / 10'
);
assert.equal(
  translate(LOCALE_DICTIONARY, 'en', 'non.existent.key'),
  'non.existent.key'
);

console.log(
  `ALL 10 ENTRY SCREEN, SESSION, ROUTING & i18n CHECKS PASSED (${trKeys.length} TR/EN keys verified)`
);
