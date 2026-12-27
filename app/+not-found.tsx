import { useRouter } from "expo-router";
import { View } from "react-native";
import { EmptyState } from "../src/components/ui";
import { useSettings } from "../src/state/AppProviders";
import { useAppTheme } from "../src/theme/useAppTheme";

export default function NotFound() {
  const { t } = useSettings();
  const theme = useAppTheme();
  const router = useRouter();
  return (
    <View style={{ flex: 1, justifyContent: "center", backgroundColor: theme.background }}>
      <EmptyState icon="compass-outline" title={t("notFound")} action={t("goHome")} onAction={() => router.replace("/")} />
    </View>
  );
}
