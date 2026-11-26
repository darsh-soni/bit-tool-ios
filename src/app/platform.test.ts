import { describe, expect, it } from 'vitest';
import { parseIOS } from './platform';

describe('parseIOS', () => {
  it('uses the Safari version when the OS token is frozen (iOS 26+)', () => {
    const ua =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
    expect(parseIOS(ua)).toEqual({ isIOS: true, uaOS: '18.6', safari: '26.1', estimate: '26.1' });
  });

  it('uses the OS token on older iOS', () => {
    const ua =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4.1 Mobile/15E148 Safari/604.1';
    expect(parseIOS(ua)).toMatchObject({ isIOS: true, uaOS: '17.4.1', estimate: '17.4.1' });
  });

  it('handles Home Screen web apps (no Version token)', () => {
    const ua =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
    expect(parseIOS(ua)).toMatchObject({
      isIOS: true,
      uaOS: '18.6',
      safari: undefined,
      estimate: '18.6',
    });
  });

  it('is not iOS on desktop', () => {
    expect(
      parseIOS('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140 Safari/537.36').isIOS,
    ).toBe(false);
  });
});
