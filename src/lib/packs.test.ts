import { describe, expect, it } from 'vitest';
import { gzipSync } from 'node:zlib';
import { OUI_PACK, PACKS, gunzipText } from './packs';

describe('packs', () => {
  it('lists the OUI pack with a URL', () => {
    expect(PACKS).toContain(OUI_PACK);
    expect(OUI_PACK.url).toMatch(/packs\/oui\.pack\.gz$/);
    expect(OUI_PACK.phase).toBeUndefined();
  });

  it('gunzips gzip bytes', async () => {
    const gz = new Uint8Array(gzipSync(Buffer.from('000000\tXerox\n', 'utf8')));
    expect(await gunzipText(gz)).toBe('000000\tXerox\n');
  });

  it('passes through text that a server already decoded', async () => {
    const plain = new TextEncoder().encode('# pack\n00000C\tCisco\n');
    expect(await gunzipText(plain)).toBe('# pack\n00000C\tCisco\n');
  });
});
