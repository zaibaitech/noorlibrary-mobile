import { screenForLink } from "../src/lib/links";

/** Expo Router asks this which screen to open for a link that started or resumed the app. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  return screenForLink(path);
}
