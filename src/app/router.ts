/** Tiny hash router: `#/dns?d=example.com&t=MX`. GitHub Pages can't rewrite paths. */
import { signal, computed } from '@preact/signals';

export interface Route {
  path: string;
  params: Record<string, string>;
}

export function parseHash(hash: string): Route {
  const h = hash.replace(/^#/, '');
  const q = h.indexOf('?');
  const rawPath = q === -1 ? h : h.slice(0, q);
  const path = '/' + rawPath.replace(/^\/+/, '').replace(/\/+$/, '');
  const params: Record<string, string> = {};
  if (q !== -1) {
    for (const [k, v] of new URLSearchParams(h.slice(q + 1))) params[k] = v;
  }
  return { path, params };
}

export function href(path: string, params?: Record<string, string | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) if (v !== undefined && v !== '') qs.set(k, v);
  const s = qs.toString();
  return `#${path.startsWith('/') ? path : '/' + path}${s ? `?${s}` : ''}`;
}

const initial = typeof location === 'undefined' ? '' : location.hash;
export const route = signal<Route>(parseHash(initial));
export const params = computed(() => route.value.params);

/** How many in-app navigations deep we are, so Back can fall back to the tab root. */
let depth = 0;

function reducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function withTransition(update: () => void) {
  const doc = document as Document & {
    startViewTransition?: (cb: () => Promise<void> | void) => unknown;
  };
  if (!doc.startViewTransition || reducedMotion()) {
    update();
    return;
  }
  doc.startViewTransition(async () => {
    update();
    // Let Preact flush the render before the "new" snapshot is taken.
    await new Promise((r) => setTimeout(r, 0));
  });
}

export function navigate(
  path: string,
  p?: Record<string, string | undefined>,
  opts: { replace?: boolean } = {},
) {
  const target = href(path, p);
  withTransition(() => {
    if (opts.replace) history.replaceState(history.state, '', target);
    else {
      history.pushState({ depth: ++depth }, '', target);
    }
    route.value = parseHash(target);
    window.scrollTo(0, 0);
  });
}

/** Update the current route's query (tool inputs) without adding history entries. */
export function setParams(p: Record<string, string | undefined>) {
  const target = href(route.value.path, p);
  history.replaceState(history.state, '', target);
  route.value = parseHash(target);
}

export function goBack(fallback: string) {
  if (depth > 0) {
    depth--;
    history.back();
  } else navigate(fallback, undefined, { replace: true });
}

export function startRouter() {
  // Route in-app hash links through navigate() for view transitions and Back tracking.
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
      return;
    const a = (e.target as Element | null)?.closest?.('a[href^="#/"]');
    if (!a || a.getAttribute('target')) return;
    e.preventDefault();
    const r = parseHash(a.getAttribute('href')!);
    navigate(r.path, r.params);
  });
  window.addEventListener('hashchange', () => {
    route.value = parseHash(location.hash);
  });
  window.addEventListener('popstate', (e) => {
    const d = (e.state as { depth?: number } | null)?.depth;
    depth = typeof d === 'number' ? d : 0;
    route.value = parseHash(location.hash);
  });
}
