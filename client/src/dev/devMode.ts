/**
 * Dev mode — explore the whole app without an account or a running API.
 *
 * When it's on, every API request is answered by an in-browser mock backend
 * (src/dev/mockBackend.ts) that mirrors the real response contracts and keeps
 * its state in localStorage, so sessions you run actually grow the tree.
 *
 * Available in `vite dev`, or in a build made with VITE_ENABLE_DEV_MODE=true.
 */
export const DEV_MODE_AVAILABLE: boolean =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEV_MODE === 'true';

const FLAG = 'ff-dev-mode';

export function isDevMode(): boolean {
  if (!DEV_MODE_AVAILABLE) return false;
  try {
    return localStorage.getItem(FLAG) === '1';
  } catch {
    return false;
  }
}

export function setDevModeFlag(on: boolean) {
  try {
    if (on) localStorage.setItem(FLAG, '1');
    else localStorage.removeItem(FLAG);
  } catch {
    /* storage blocked — dev mode just won't survive a reload */
  }
}
