import React, { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
// One file per weight. Importing from the package index bundles every weight it has.
import { ScheherazadeNew_400Regular } from "@expo-google-fonts/scheherazade-new/400Regular";
import { ScheherazadeNew_700Bold } from "@expo-google-fonts/scheherazade-new/700Bold";
import { Literata_400Regular } from "@expo-google-fonts/literata/400Regular";
import { Literata_400Regular_Italic } from "@expo-google-fonts/literata/400Regular_Italic";
import { Literata_600SemiBold } from "@expo-google-fonts/literata/600SemiBold";
import { AuthProvider, SettingsProvider } from "../src/state/AppProviders";
import { LibraryProvider } from "../src/state/LibraryProvider";
import { SyncProvider } from "../src/state/SyncProvider";
import { useAppTheme } from "../src/theme/useAppTheme";

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootStack() {
  const theme = useAppTheme();
  return (
    <>
      <StatusBar style={theme.dark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="reader/[id]" options={{ animation: "fade" }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    ScheherazadeNew_400Regular,
    ScheherazadeNew_700Bold,
    Literata_400Regular,
    Literata_400Regular_Italic,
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
            <LibraryProvider>
              <SyncProvider>
                <RootStack />
              </SyncProvider>
            </LibraryProvider>
          </AuthProvider>
        </SettingsProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
