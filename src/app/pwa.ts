/** Service worker registration with an "Update ready" prompt (registerType: 'prompt'). */
import { signal } from '@preact/signals';
import { registerSW } from 'virtual:pwa-register';

export const needRefresh = signal(false);
export const offlineReady = signal(false);
export const swState = signal<string>('not registered');

let registration: ServiceWorkerRegistration | undefined;
let updateSW: ((reload?: boolean) => Promise<void>) | undefined;

export function startPWA() {
  if (!('serviceWorker' in navigator)) {
    swState.value = 'unsupported';
    return;
  }
  updateSW = registerSW({
    onNeedRefresh() {
      needRefresh.value = true;
    },
    onOfflineReady() {
      offlineReady.value = true;
    },
    onRegisteredSW(_url, reg) {
      registration = reg;
      swState.value = describe(reg);
      // Check for a new version whenever the app comes back to the foreground.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void reg?.update().catch(() => {});
      });
    },
    onRegisterError() {
      swState.value = 'registration failed';
    },
  });
}

export function describe(reg?: ServiceWorkerRegistration): string {
  if (!reg) return 'not registered';
  const parts: string[] = [];
  if (reg.active) parts.push(`active (${reg.active.state})`);
  if (reg.waiting) parts.push('update waiting');
  if (reg.installing) parts.push('installing');
  if (navigator.serviceWorker.controller) parts.push('controlling this page');
  else parts.push('not controlling yet');
  return parts.join(', ');
}

export function applyUpdate() {
  void updateSW?.(true);
}

/** Ask the server for a new version. Resolves to a human-readable outcome. */
export async function checkForUpdate(): Promise<string> {
  if (!registration) return 'The service worker is not registered (are you in development mode?).';
  if (!navigator.onLine) return "You're offline. Connect and try again.";
  try {
    await registration.update();
  } catch {
    return "Couldn't reach the server to check for updates.";
  }
  swState.value = describe(registration);
  if (registration.waiting || registration.installing || needRefresh.value) {
    return 'An update is downloading or ready. Tap the banner to reload.';
  }
  return "You're on the latest version.";
}

export const VERSION = {
  version: __APP_VERSION__,
  sha: __GIT_SHA__,
  date: __BUILD_DATE__,
  label: `${__APP_VERSION__} (${__GIT_SHA__}, ${__BUILD_DATE__})`,
};
