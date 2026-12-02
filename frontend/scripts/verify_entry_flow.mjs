/**
 * Zero-dependency Node verification suite for Entry Screen logic:
 * - Industry registry extensibility (Plastic & Textile)
 * - Username validation & trimming
 * - Lightweight user session persistence & industry switching
 * - URL routing (/ , /factory/plastic , /factory/textile)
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

// 1. Entry screen appears at '/'
assert.deepEqual(parseRoute('/'), {
  view: 'entry',
  industryId: null,
  pathname: '/',
});

// 2. Empty & whitespace usernames are rejected
for (const invalid of ['', '   ', '\t\n  ', null, undefined]) {
  const res = validateUsername(invalid);
  assert.equal(res.valid, false, `Expected invalid username for ${JSON.stringify(invalid)}`);
  assert.ok(res.error.length > 0);
}

// 3. Valid username is accepted and trimmed
const validRes = validateUsername('  muhendis_01  ');
assert.equal(validRes.valid, true);
assert.equal(validRes.value, 'muhendis_01');
assert.equal(validRes.error, '');

// 4. Industry registry contains Plastic and Textile (both selectable)
assert.ok(INDUSTRIES.length >= 2);
assert.equal(isValidIndustryId('plastic'), true);
assert.equal(isValidIndustryId('textile'), true);
assert.equal(getIndustryById('plastic').name, 'Plastic');
assert.equal(getIndustryById('plastic').route, '/factory/plastic');
assert.equal(getIndustryById('textile').name, 'Textile');
assert.equal(getIndustryById('textile').route, '/factory/textile');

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

console.log('ALL 7 ENTRY SCREEN, SESSION, REGISTRY & ROUTING CHECKS PASSED');
