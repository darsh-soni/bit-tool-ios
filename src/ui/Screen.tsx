import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ChevronLeft } from 'lucide-preact';
import { goBack } from '../app/router';

interface ScreenProps {
  title: string;
  /** Show a Back button; the value is the route to fall back to when there's no history. */
  back?: string;
  backLabel?: string;
  /** Top-right buttons. */
  actions?: ComponentChildren;
  /** Large title that collapses into the top bar on scroll (default true). */
  large?: boolean;
  /** Fixed bar just above the tab bar for primary actions. */
  actionBar?: ComponentChildren;
  children: ComponentChildren;
}

export function Screen({
  title,
  back,
  backLabel = 'Back',
  actions,
  large = true,
  actionBar,
  children,
}: ScreenProps) {
  const sentinel = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(!large);

  useEffect(() => {
    document.title = title;
    if (!large || !sentinel.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setCollapsed(!e!.isIntersecting), {
      rootMargin: '-60px 0px 0px 0px',
    });
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [large, title]);

  return (
    <div class="screen">
      <header class={`topbar${collapsed ? ' collapsed' : ''}${large ? '' : ' small'}`}>
        <div class="topbar-row">
          <div class="topbar-left">
            {back !== undefined && (
              <button
                type="button"
                class="icon-btn"
                onClick={() => goBack(back)}
                aria-label={backLabel}
              >
                <ChevronLeft size={26} aria-hidden="true" />
                <span class="t-body">{backLabel}</span>
              </button>
            )}
          </div>
          <div class="topbar-title" aria-hidden={large ? 'true' : undefined}>
            {title}
          </div>
          <div class="topbar-right">{actions}</div>
        </div>
      </header>
      {large && (
        <h1 class="large-title" ref={sentinel as never}>
          {title}
        </h1>
      )}
      {!large && <h1 class="visually-hidden">{title}</h1>}
      <div class="screen-body">{children}</div>
      {actionBar && <div class="actionbar">{actionBar}</div>}
    </div>
  );
}
