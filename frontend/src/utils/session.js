/**
 * Lightweight client-side user session management (no authentication / passwords).
 * Persists username, selected industry, and session timestamp in localStorage.
 */

import { DEFAULT_INDUSTRY_ID, isValidIndustryId } from '../config/industries.js';

export const SESSION_STORAGE_KEY = 'factory_simulator_user_session';

export function validateUsername(rawValue) {
  const trimmed = typeof rawValue === 'string' ? rawValue.trim() : '';
  if (!trimmed) {
    return {
      valid: false,
      value: '',
      error: 'Please enter a username to continue.',
    };
  }
  return {
    valid: true,
    value: trimmed,
    error: '',
  };
}

export function loadUserSession() {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const check = validateUsername(parsed?.username);
    if (!check.valid) return null;

    const selectedIndustry = isValidIndustryId(parsed?.selectedIndustry)
      ? parsed.selectedIndustry
      : DEFAULT_INDUSTRY_ID;

    return {
      username: check.value,
      selectedIndustry,
      createdAt: parsed?.createdAt || new Date().toISOString(),
      updatedAt: parsed?.updatedAt || parsed?.createdAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveUserSession({ username, selectedIndustry }) {
  const check = validateUsername(username);
  if (!check.valid) {
    throw new Error(check.error);
  }
  const existing = loadUserSession();
  const now = new Date().toISOString();
  const normalizedIndustry = isValidIndustryId(selectedIndustry)
    ? selectedIndustry
    : DEFAULT_INDUSTRY_ID;

  const session = {
    username: check.value,
    selectedIndustry: normalizedIndustry,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
  return session;
}

export function updateSessionIndustry(selectedIndustry) {
  const existing = loadUserSession();
  if (!existing || !isValidIndustryId(selectedIndustry)) {
    return existing;
  }
  return saveUserSession({
    username: existing.username,
    selectedIndustry,
  });
}

export function clearUserSession() {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
