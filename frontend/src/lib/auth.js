import { useSyncExternalStore } from 'react';

const KEY = 'supervisi_auth';
const listeners = new Set();

function decodeExp(token) {
  try {
    const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b64)).exp * 1000;
  } catch {
    return 0;
  }
}

function load() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || 'null');
    return a?.token && decodeExp(a.token) > Date.now() ? a : null;
  } catch {
    return null;
  }
}

let current = load();
const emit = () => listeners.forEach((l) => l());

export function setAuth(auth) {
  localStorage.setItem(KEY, JSON.stringify(auth));
  current = auth;
  emit();
}

export function clearAuth() {
  localStorage.removeItem(KEY);
  current = null;
  emit();
}

export function getToken() {
  if (current && decodeExp(current.token) <= Date.now()) clearAuth();
  return current?.token ?? null;
}

const subscribe = (cb) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const snapshot = () => (current && decodeExp(current.token) > Date.now() ? current : null);

export const useAuth = () => useSyncExternalStore(subscribe, snapshot);