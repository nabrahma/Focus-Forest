import { useSyncExternalStore } from 'react';

/**
 * Readable text: swaps the pixel font for Atkinson Hyperlegible in running
 * text (a setting on Me). Kept per device, applied before first paint.
 */
const KEY = 'ff-readable';
const subs = new Set<() => void>();

const read = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

export function applyReadable(on = read()) {
  document.documentElement.classList.toggle('ff-readable', on);
}

export function setReadable(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* private mode: this visit only */
  }
  applyReadable(on);
  subs.forEach(f => f());
}

export const useReadable = () =>
  useSyncExternalStore(
    f => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    read
  );
