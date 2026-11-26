import { signal, effect } from '@preact/signals';
import { getSetting, setSetting } from '../lib/storage';

export type Appearance = 'system' | 'light' | 'dark';

const stored = getSetting('appearance');
export const appearance = signal<Appearance>(
  stored === 'light' || stored === 'dark' ? stored : 'system',
);

const THEME_COLORS = { light: '#F2F4F8', dark: '#060D1A' };

export function startTheme() {
  effect(() => {
    const a = appearance.value;
    const root = document.documentElement;
    if (a === 'system') {
      delete root.dataset.theme;
      setSetting('appearance', null);
    } else {
      root.dataset.theme = a;
      setSetting('appearance', a);
    }
    // Keep the browser chrome colour in step with a manual override.
    const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
    metas.forEach((m) => {
      const scheme = m.dataset.scheme ?? (m.media.includes('dark') ? 'dark' : 'light');
      m.dataset.scheme = scheme;
      m.content = THEME_COLORS[a === 'system' ? (scheme as 'light' | 'dark') : a];
    });
  });
}
