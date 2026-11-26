import { signal } from '@preact/signals';

export interface ToastMsg {
  id: number;
  text: string;
}

export const toasts = signal<ToastMsg[]>([]);
let next = 1;

/** Show a short toast ("Copied" is 1.5 s; longer messages stay a little longer). */
export function toast(text: string, ms = text.length > 24 ? 4000 : 1500) {
  const id = next++;
  toasts.value = [{ id, text }];
  setTimeout(() => {
    toasts.value = toasts.value.filter((t) => t.id !== id);
  }, ms);
}
