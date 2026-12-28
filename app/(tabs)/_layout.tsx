import { useWindowDimensions } from "react-native";
import { Tabs } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth, useSettings } from "../../src/state/AppProviders";
import { useAppTheme } from "../../src/theme/useAppTheme";

const icon = (name: "home" | "book" | "search" | "person") =>
  function TabIcon({ color, focused, size }: { color: string; focused: boolean; size: number }) {
    return <Ionicons name={focused ? name : (`${name}-outline` as const)} color={color} size={size} />;
  };

export default function TabsLayout() {
  const { t } = useSettings();
  const { account, configured } = useAuth();
  const invite = !account && configured;
  const { width, fontScale } = useWindowDimensions();
  // The longer label would be cut off on the narrowest phones and with large text.
  const roomy = width / 4 >= 86 * Math.max(1, fontScale);
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.muted,
        tabBarStyle: { backgroundColor: theme.surface, borderTopColor: theme.line, height: 62 + insets.bottom, paddingTop: 4 },
        tabBarLabelStyle: { fontSize: 12, lineHeight: 16, fontWeight: "600" },
        sceneStyle: { backgroundColor: theme.background },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen name="index" options={{ title: t("tabHome"), tabBarIcon: icon("home") }} />
      <Tabs.Screen name="my-books" options={{ title: t("tabMyBooks"), tabBarIcon: icon("book") }} />
      <Tabs.Screen name="browse" options={{ title: t("tabBrowse"), tabBarIcon: icon("search") }} />
      <Tabs.Screen name="account" options={{ title: invite && roomy ? t("tabSignIn") : t("tabAccount"), tabBarAccessibilityLabel: invite ? t("signInOrCreate") : t("tabAccount"), tabBarIcon: icon("person") }} />
    </Tabs>
  );
}
