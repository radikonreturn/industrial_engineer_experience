/**
 * Lightweight History API router supporting:
 *   /                    -> Entry screen
 *   /factory/:industryId -> Selected industry workspace (/factory/plastic, /factory/textile, ...)
 */

import { isValidIndustryId } from '../config/industries.js';

export const ROUTE_CHANGE_EVENT = 'factory:routechange';

export function buildFactoryRoute(industryId) {
  return `/factory/${encodeURIComponent(String(industryId).trim().toLowerCase())}`;
}

export function parseRoute(pathname) {
  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
  if (cleanPath === '/' || cleanPath === '') {
    return { view: 'entry', industryId: null, pathname: '/' };
  }

  const match = cleanPath.match(/^\/factory\/([^/]+)$/i);
  if (match) {
    const industryId = decodeURIComponent(match[1]).toLowerCase();
    if (isValidIndustryId(industryId)) {
      return { view: 'factory', industryId, pathname: buildFactoryRoute(industryId) };
    }
  }

  return { view: 'entry', industryId: null, pathname: '/' };
}

export function navigateTo(path, { replace = false } = {}) {
  const target = path || '/';
  if (window.location.pathname !== target) {
    if (replace) {
      window.history.replaceState({}, '', target);
    } else {
      window.history.pushState({}, '', target);
    }
  }
  window.dispatchEvent(new CustomEvent(ROUTE_CHANGE_EVENT, { detail: { pathname: target } }));
}
