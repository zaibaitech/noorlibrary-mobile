import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth, useSettings } from "../state/AppProviders";
import { GUTTER, rowDir } from "../theme/layout";
import { textStyle } from "../theme/type";
import { useAppTheme } from "../theme/useAppTheme";
import { IconButton } from "./ui";

/** Home's header: the app icon, the name, and the way to the account. Stays in place while the shelves scroll. */
export function BrandHeader() {
  const { t, isRTL } = useSettings();
  const { account } = useAuth();
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: insets.top + 8, backgroundColor: theme.background, borderColor: theme.line, flexDirection: rowDir(isRTL) }]}>
      <Image source={require("../../assets/images/icon.png")} style={[styles.logo, { borderColor: theme.line, borderWidth: theme.dark ? StyleSheet.hairlineWidth : 0 }]} contentFit="cover" accessible={false} />
      <View style={{ flex: 1 }}>
        <Text style={[textStyle("title", t("appName"), undefined, isRTL), isRTL ? styles.nameAr : styles.name, { color: theme.text }]} numberOfLines={1} maxFontSizeMultiplier={1.3} accessibilityRole="header">
          {t("appName")}
        </Text>
        <Text style={[isRTL ? styles.lineAr : styles.line, { color: theme.gold }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
          {t("brandLine")}
        </Text>
      </View>
      <IconButton
        icon={account ? "person-circle" : "person-circle-outline"}
        size={30}
        color={theme.accent}
        label={account ? t("tabAccount") : t("signInOrCreate")}
        onPress={() => router.navigate("/account")}
        style={isRTL ? { marginLeft: -9 } : { marginRight: -9 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: GUTTER, paddingBottom: 10, alignItems: "center", gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  logo: { width: 44, height: 44, borderRadius: 11 },
  name: { lineHeight: 29 },
  nameAr: { fontSize: 24, lineHeight: 34 },
  line: { fontSize: 11, lineHeight: 15, fontWeight: "600", letterSpacing: 1.8, textTransform: "uppercase" },
  lineAr: { fontSize: 13, lineHeight: 18, fontWeight: "600", textAlign: "right" },
});
