/** Runtime facts about the device and how the app is running. */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true
  );
}

export interface IOSInfo {
  isIOS: boolean;
  /** OS token from the UA, e.g. "18.6". Frozen by Apple since iOS 26, so it can under-report. */
  uaOS?: string;
  /** Safari "Version/x.y" token; tracks the real iOS release since iOS 26. */
  safari?: string;
  /** Best estimate of the iOS version. */
  estimate?: string;
}

export function parseIOS(ua: string): IOSInfo {
  const isIOS = /\b(iPhone|iPad|iPod)\b/.test(ua) || (/Macintosh/.test(ua) && /Mobile\//.test(ua));
  const os = /OS (\d+)[_.](\d+)(?:[_.](\d+))?/.exec(ua);
  const uaOS = os ? [os[1], os[2], os[3]].filter(Boolean).join('.') : undefined;
  const ver = /Version\/(\d+(?:\.\d+)*)/.exec(ua)?.[1];
  let estimate = uaOS;
  if (ver && uaOS) {
    const vMajor = Number(ver.split('.')[0]);
    const osMajor = Number(uaOS.split('.')[0]);
    estimate = vMajor >= 26 && vMajor > osMajor ? ver : uaOS;
  }
  return { isIOS, uaOS, safari: ver, estimate: isIOS ? estimate : undefined };
}
