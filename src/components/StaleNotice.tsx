import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSettings } from "../state/AppProviders";
import { useLibrary } from "../state/LibraryProvider";
import { useAppTheme } from "../theme/useAppTheme";
import { GUTTER, radius, rowDir } from "../theme/layout";
import { type } from "../theme/type";

export function formatDate(iso: string, language: "en" | "ar"): string {
  return new Date(iso).toLocaleDateString(language === "ar" ? "ar" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
}

/** Shown only while the service cannot be reached; goes away by itself on the next successful refresh. */
export function StaleNotice() {
  const { t, language, isRTL } = useSettings();
  const theme = useAppTheme();
  const { staleSince, refreshing, refresh } = useLibrary();
  if (!staleSince) return null;
  const text = staleSince === "bundled" ? t("offlineNotice") : t("offlineNoticeDated", { date: formatDate(staleSince, language) });
  return (
    <View style={[styles.box, { backgroundColor: theme.sunken, flexDirection: rowDir(isRTL) }]} accessibilityLiveRegion="polite">
      <Ionicons name="cloud-offline-outline" size={20} color={theme.muted} />
      <Text style={[type.caption, { color: theme.muted, flex: 1, textAlign: isRTL ? "right" : "left" }]}>{text}</Text>
      <Pressable onPress={() => void refresh()} disabled={refreshing} accessibilityRole="button" hitSlop={8} style={styles.retry}>
        <Text style={[type.caption, { color: theme.accent, fontWeight: "700", opacity: refreshing ? 0.5 : 1 }]}>{t("retry")}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: GUTTER, marginTop: 12, paddingHorizontal: 14, borderRadius: radius.md, alignItems: "center", gap: 10 },
  retry: { minHeight: 46, justifyContent: "center" },
});
