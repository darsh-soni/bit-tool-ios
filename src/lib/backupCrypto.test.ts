import { describe, expect, it } from 'vitest';
import { decryptBackup, encryptBackup, isEncryptedBackup } from './backupCrypto';

const IT = 10_000; // fast for tests; the app uses 600k

describe('encrypted backups', () => {
  it('round-trips and uses fresh salt and IV each time', async () => {
    const a = await encryptBackup('{"hello":"wörld"}', 'correct horse', IT);
    const b = await encryptBackup('{"hello":"wörld"}', 'correct horse', IT);
    expect(isEncryptedBackup(a)).toBe(true);
    expect(a.kdf.salt).not.toBe(b.kdf.salt);
    expect(a.cipher.iv).not.toBe(b.cipher.iv);
    expect(a.data).not.toContain('hello');
    expect(await decryptBackup(JSON.parse(JSON.stringify(a)), 'correct horse')).toBe(
      '{"hello":"wörld"}',
    );
  });

  it('rejects a wrong passphrase and tampering', async () => {
    const e = await encryptBackup('secret data', 'passphrase-1', IT);
    await expect(decryptBackup(e, 'passphrase-2')).rejects.toThrow(/Wrong passphrase/);
    const bytes = atob(e.data).split('');
    bytes[0] = String.fromCharCode(bytes[0]!.charCodeAt(0) ^ 1);
    await expect(
      decryptBackup({ ...e, data: btoa(bytes.join('')) }, 'passphrase-1'),
    ).rejects.toThrow(/damaged/);
  });

  it('validates inputs', async () => {
    await expect(encryptBackup('x', 'short', IT)).rejects.toThrow(/8 characters/);
    const e = await encryptBackup('x', 'long enough', IT);
    await expect(
      decryptBackup({ ...e, kdf: { ...e.kdf, iterations: 1 } }, 'long enough'),
    ).rejects.toThrow(/invalid/);
    expect(isEncryptedBackup({ format: 'bitpocket-backup' })).toBe(false);
  });
});
