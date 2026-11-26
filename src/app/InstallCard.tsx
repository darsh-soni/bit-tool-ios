import { useState } from 'preact/hooks';
import { Share, SquarePlus, X, Ellipsis } from 'lucide-preact';
import { isStandalone } from './platform';
import { getSetting, setSetting } from '../lib/storage';
import { APP_NAME } from './brand';

/** Shown only in the browser (not when running as a Home Screen web app). */
export function InstallCard() {
  const [hidden, setHidden] = useState(
    () => isStandalone() || getSetting('install-dismissed') === '1',
  );
  if (hidden) return null;
  return (
    <section class="section" aria-labelledby="install-h">
      <div class="card">
        <div class="sheet-head">
          <h2 id="install-h" class="t-headline" style={{ margin: 0 }}>
            Install {APP_NAME}
          </h2>
          <button
            type="button"
            class="icon-btn"
            aria-label="Dismiss install instructions"
            onClick={() => {
              setSetting('install-dismissed', '1');
              setHidden(true);
            }}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <p class="t-subhead muted" style={{ margin: '4px 0 0' }}>
          Add it to your Home Screen so it opens full-screen and works offline.
        </p>
        <ol class="t-subhead">
          <li>
            In Safari, tap <Share size={16} class="inline-icon" aria-label="Share" /> Share (on iOS
            26 it may be under the <Ellipsis size={16} class="inline-icon" aria-label="More" />{' '}
            button).
          </li>
          <li>
            Choose <SquarePlus size={16} class="inline-icon" aria-hidden="true" />{' '}
            <strong>Add to Home Screen</strong>.
          </li>
          <li>
            Make sure <strong>Open as Web App</strong> is on, then tap <strong>Add</strong>.
          </li>
        </ol>
      </div>
    </section>
  );
}
