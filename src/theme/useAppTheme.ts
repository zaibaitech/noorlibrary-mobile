import { useSettings } from "../state/AppProviders";
import { appDark, appLight } from "./colors";

export function useAppTheme() {
  return useSettings().dark ? appDark : appLight;
}
