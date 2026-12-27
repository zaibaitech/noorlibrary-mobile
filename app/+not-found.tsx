import { Link, Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useSettings } from "../src/state/AppProviders";
import { useAppTheme } from "../src/theme/useAppTheme";

export default function NotFound() {
  const { t } = useSettings();
  const theme = useAppTheme();
  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: t("notFound") }} />
      <Text style={{ color: theme.text, fontSize: 16 }}>{t("notFound")}</Text>
      <Link href="/" style={[styles.link, { color: theme.accent }]}>
        {t("goHome")}
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20 },
  link: { marginTop: 16, fontSize: 15, fontWeight: "600" },
});
