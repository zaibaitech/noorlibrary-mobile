import { useColorScheme } from "react-native";
import { appDark, appLight } from "./colors";

export function useAppTheme() {
  const scheme = useColorScheme();
  return scheme === "dark" ? appDark : appLight;
}
