/** App-wide chrome: tab bar, toasts, update and offline banners. */
import { useEffect, useState } from 'preact/hooks';
import { BookOpen, House, Network, RefreshCw, Wrench, ScanLine, WifiOff } from 'lucide-preact';
import { route } from './router';
import { toolById, type TabId } from './registry';
import { toasts } from './toast';
import { applyUpdate, needRefresh } from './pwa';

export const TABS: { id: TabId; label: string; path: string; icon: typeof House }[] = [
  { id: 'home', label: 'Home', path: '/', icon: House },
  { id: 'network', label: 'Network', path: '/network', icon: Network },
  { id: 'field', label: 'Field', path: '/field', icon: ScanLine },
  { id: 'toolbox', label: 'Toolbox', path: '/toolbox', icon: Wrench },
  { id: 'library', label: 'Library', path: '/library', icon: BookOpen },
];

export function activeTab(path: string): TabId {
  const seg = path.split('/')[1] ?? '';
  if (seg === '' || seg === 'settings') return 'home';
  if (seg === 'network' || seg === 'field' || seg === 'toolbox' || seg === 'library') return seg;
  return toolById(seg)?.tab ?? 'home';
}

export function TabBar() {
  const current = activeTab(route.value.path);
  return (
    <nav class="tabbar" aria-label="Tabs">
      {TABS.map((t) => {
        const Icon = t.icon;
        const active = t.id === current;
        return (
          <a
            key={t.id}
            class="tab"
            href={`#${t.path}`}
            aria-current={active ? 'page' : undefined}
            onClick={(e) => {
              // Re-tapping the current tab at its root scrolls to the top, like iOS.
              if (active && route.value.path === t.path) {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
          >
            <Icon size={24} strokeWidth={active ? 2.4 : 1.9} aria-hidden="true" />
            <span>{t.label}</span>
          </a>
        );
      })}
    </nav>
  );
}

export function Toasts() {
  return (
    <div class="toast-host" role="status" aria-live="polite">
      {toasts.value.map((t) => (
        <div key={t.id} class={`toast${t.text.length > 40 ? ' long' : ''}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

export function UpdateBanner() {
  if (!needRefresh.value) return null;
  return (
    <button type="button" class="banner banner-update" onClick={applyUpdate}>
      <RefreshCw size={20} aria-hidden="true" />
      Update ready, tap to reload
    </button>
  );
}

export function useOnline() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div class="banner banner-offline" role="status">
      <WifiOff size={18} aria-hidden="true" />
      Offline. Tools work; live lookups are paused.
    </div>
  );
}
