export interface LaunchScreen {
  w: number;
  h: number;
  dpr: number;
  devices: string;
}
export const LAUNCH_SCREENS: LaunchScreen[];
export function launchFile(s: LaunchScreen): string;
