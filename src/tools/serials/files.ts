/** Browser glue for Serial capture: photo downscaling and sharing/downloading export files. */
import { fitWithin } from './logic';

export const PHOTO_MAX = 1280;
export const PHOTO_QUALITY = 0.7;

/** Downscale a camera photo to max 1280 px JPEG (~0.7) and return it as a data URL. */
export async function downscalePhoto(file: Blob): Promise<string> {
  const bmp = await createImageBitmap(file);
  try {
    const { width, height } = fitWithin(bmp.width, bmp.height, PHOTO_MAX);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable.');
    ctx.drawImage(bmp, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', PHOTO_QUALITY);
  } finally {
    bmp.close();
  }
}

export type Delivery = 'shared' | 'downloaded' | 'cancelled';

/**
 * Share a file through the iOS share sheet when the browser can share files; otherwise
 * download it (Safari opens a preview with its own Share button).
 */
export async function shareOrDownload(name: string, type: string, text: string): Promise<Delivery> {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // NotAllowedError (e.g. lost user activation): fall through to a download.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return 'downloaded';
}
