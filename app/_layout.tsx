import React, { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts, ScheherazadeNew_400Regular, ScheherazadeNew_700Bold } from "@expo-google-fonts/scheherazade-new";
import { Amiri_400Regular, Amiri_700Bold } from "@expo-google-fonts/amiri";
import { Literata_400Regular, Literata_600SemiBold } from "@expo-google-fonts/literata";
import { AuthProvider, SettingsProvider, useSettings } from "../src/state/AppProviders";
import { useAppTheme } from "../src/theme/useAppTheme";

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootStack() {
  const theme = useAppTheme();
  const { t } = useSettings();
  return (
    <>
      <StatusBar style={theme.dark ? "light" : "dark"} />
      <Stack screenOptions={{ headerStyle: { backgroundColor: theme.background }, headerTintColor: theme.text, contentStyle: { backgroundColor: theme.background } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="book/[id]" options={{ title: "" }} />
        <Stack.Screen name="reader/[id]" options={{ headerShown: false, animation: "fade" }} />
        <Stack.Screen name="+not-found" options={{ title: t("notFound") }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    ScheherazadeNew_400Regular,
    ScheherazadeNew_700Bold,
    Amiri_400Regular,
    Amiri_700Bold,
    Literata_400Regular,
    Literata_600SemiBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SettingsProvider>
          <AuthProvider>
            <RootStack />
          </AuthProvider>
        </SettingsProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
