/**
 * Passphrase-encrypted backups: PBKDF2-SHA-256 key derivation + AES-256-GCM, all WebCrypto.
 * The passphrase is never stored. A wrong passphrase or a tampered file fails the GCM tag check.
 */
export const ENCRYPTED_FORMAT = 'bitpocket-backup-encrypted';
export const DEFAULT_ITERATIONS = 600_000;

export interface EncryptedBackup {
  format: typeof ENCRYPTED_FORMAT;
  version: 1;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string };
  cipher: { name: 'AES-GCM'; iv: string };
  data: string;
}

const b64 = (u: Uint8Array) => {
  let s = '';
  for (const b of u) s += String.fromCharCode(b);
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase.normalize('NFC')),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export function isEncryptedBackup(x: unknown): x is EncryptedBackup {
  return !!x && typeof x === 'object' && (x as { format?: unknown }).format === ENCRYPTED_FORMAT;
}

export async function encryptBackup(
  plaintext: string,
  passphrase: string,
  iterations = DEFAULT_ITERATIONS,
): Promise<EncryptedBackup> {
  if (passphrase.length < 8) throw new Error('Use a passphrase of at least 8 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, iterations);
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    new TextEncoder().encode(plaintext),
  );
  return {
    format: ENCRYPTED_FORMAT,
    version: 1,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations, salt: b64(salt) },
    cipher: { name: 'AES-GCM', iv: b64(iv) },
    data: b64(new Uint8Array(ct)),
  };
}

export async function decryptBackup(env: EncryptedBackup, passphrase: string): Promise<string> {
  if (env.version !== 1 || env.kdf?.name !== 'PBKDF2' || env.cipher?.name !== 'AES-GCM') {
    throw new Error('Unsupported encrypted backup format.');
  }
  const iterations = env.kdf.iterations;
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 10_000_000) {
    throw new Error('The backup has an invalid key setting.');
  }
  let key: CryptoKey;
  let pt: ArrayBuffer;
  try {
    key = await deriveKey(passphrase, unb64(env.kdf.salt), iterations);
    pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: unb64(env.cipher.iv) as BufferSource },
      key,
      unb64(env.data) as BufferSource,
    );
  } catch {
    throw new Error('Wrong passphrase, or the file is damaged.');
  }
  return new TextDecoder().decode(pt);
}
