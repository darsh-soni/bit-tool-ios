// Portrait launch-screen sizes for current iPhones (CSS points × device pixel ratio).
// Used by scripts/gen-assets.mjs (to render PNGs) and vite.config.ts (to emit <link> tags).
export const LAUNCH_SCREENS = [
  { w: 440, h: 956, dpr: 3, devices: 'iPhone 16 Pro Max, 17 Pro Max' },
  { w: 420, h: 912, dpr: 3, devices: 'iPhone Air' },
  { w: 402, h: 874, dpr: 3, devices: 'iPhone 16 Pro, 17, 17 Pro' },
  { w: 430, h: 932, dpr: 3, devices: 'iPhone 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus' },
  { w: 393, h: 852, dpr: 3, devices: 'iPhone 14 Pro, 15, 15 Pro, 16' },
  { w: 428, h: 926, dpr: 3, devices: 'iPhone 12/13 Pro Max, 14 Plus' },
  { w: 390, h: 844, dpr: 3, devices: 'iPhone 12, 13, 14, 16e, 17e' },
  { w: 375, h: 812, dpr: 3, devices: 'iPhone X, XS, 11 Pro, 12/13 mini' },
  { w: 414, h: 896, dpr: 3, devices: 'iPhone XS Max, 11 Pro Max' },
  { w: 414, h: 896, dpr: 2, devices: 'iPhone XR, 11' },
  { w: 375, h: 667, dpr: 2, devices: 'iPhone SE (2nd/3rd gen), 8' },
];

export const launchFile = (s) => `splash/launch-${s.w * s.dpr}x${s.h * s.dpr}.png`;
