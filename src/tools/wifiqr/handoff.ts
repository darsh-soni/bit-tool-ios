/**
 * In-memory handoff of a scanned WIFI: payload (which may hold a password) from the Scanner to
 * the Wi-Fi QR tool. Never put it in the URL or storage; cleared once read.
 */
let pending: string | null = null;

export function setWifiHandoff(payload: string): void {
  pending = payload;
}

export function takeWifiHandoff(): string | null {
  const v = pending;
  pending = null;
  return v;
}
