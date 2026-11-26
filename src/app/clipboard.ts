import { toast } from './toast';

function legacyCopy(text: string): boolean {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok: boolean;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

/**
 * Copy text and confirm with a toast. `sensitive` adds the reminder that iOS can't clear
 * the clipboard automatically (used for generated passwords).
 */
export async function copyText(
  text: string,
  opts: { sensitive?: boolean; quiet?: boolean } = {},
): Promise<boolean> {
  let ok: boolean;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    ok = legacyCopy(text);
  }
  if (!opts.quiet) {
    if (!ok) toast("Couldn't copy. Select the text and copy it manually.", 3500);
    else if (opts.sensitive)
      toast(
        "Copied. iOS can't clear the clipboard automatically — copy something else when you're done.",
        5000,
      );
    else toast('Copied');
  }
  return ok;
}

export type ReadResult =
  { ok: true; text: string } | { ok: false; reason: 'unsupported' | 'denied' | 'empty' };

/** Read the clipboard. On iOS this shows the system "Paste" callout the user must tap. */
export async function readClipboard(): Promise<ReadResult> {
  if (!navigator.clipboard?.readText) return { ok: false, reason: 'unsupported' };
  try {
    const text = await navigator.clipboard.readText();
    return text.trim() ? { ok: true, text } : { ok: false, reason: 'empty' };
  } catch {
    return { ok: false, reason: 'denied' };
  }
}
