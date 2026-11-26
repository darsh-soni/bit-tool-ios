import { Fragment } from 'preact';
import { route } from './router';
import { toolById } from './registry';
import { useLazy } from './lazy';
import { Home } from './Home';
import { TabScreen } from './TabScreen';
import { LibraryTab } from './LibraryTab';
import { ToolHost } from './ToolHost';
import { OfflineBanner, TabBar, Toasts, UpdateBanner } from './Chrome';
import { Screen, EmptyState } from '../ui';

const loadSettings = () => import('./Settings');

function SettingsRoute() {
  const S = useLazy(loadSettings);
  return S && !(S instanceof Error) ? (
    <S />
  ) : (
    <Screen title="Settings" back="/">
      {null}
    </Screen>
  );
}

const loadLibraryPage = () => import('./LibraryPage');

/** `#/library/<slug>`: lazy so marked and the page chunks stay out of the initial bundle. */
function LibraryPageRoute() {
  const P = useLazy(loadLibraryPage);
  if (P && !(P instanceof Error)) return <P />;
  return (
    <Screen title="Library" back="/library" backLabel="Library">
      {P instanceof Error ? <EmptyState title="Couldn't open this page" text={P.message} /> : null}
    </Screen>
  );
}

function NotFound({ path }: { path: string }) {
  return (
    <Screen title="Not found" back="/" backLabel="Home">
      <EmptyState title="There's nothing here" text={<span class="mono">{path}</span>} />
    </Screen>
  );
}

function Router() {
  const { path } = route.value;
  const [, seg = '', sub] = path.split('/');
  let screen;
  if (seg === '') screen = <Home />;
  else if (seg === 'network' || seg === 'field' || seg === 'toolbox')
    screen = <TabScreen tab={seg} />;
  else if (seg === 'library' && !sub) screen = <LibraryTab />;
  else if (seg === 'library') screen = <LibraryPageRoute />;
  else if (seg === 'settings') screen = <SettingsRoute />;
  else {
    const tool = toolById(seg);
    screen = tool ? <ToolHost tool={tool} /> : <NotFound path={path} />;
  }
  return <Fragment key={path}>{screen}</Fragment>;
}

export function App() {
  return (
    <>
      <OfflineBanner />
      <UpdateBanner />
      <main id="main">
        <Router />
      </main>
      <TabBar />
      <Toasts />
    </>
  );
}
