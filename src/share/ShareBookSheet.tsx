import React, { useState } from "react";
import { Platform, Pressable, Share, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { CatalogBook } from "../api/types";
import { displayAuthor, displayTitle } from "../components/BookCard";
import { Sheet, type IconName } from "../components/ui";
import { bookUrl } from "../lib/links";
import { useSettings } from "../state/AppProviders";
import { radius, rowDir } from "../theme/layout";
import { type } from "../theme/type";
import { useAppTheme } from "../theme/useAppTheme";
import { SharePoster } from "./ShareCard";

/** Share a book: a poster to post, or its link. */
export function ShareBookSheet({ book, visible, onClose }: { book: CatalogBook; visible: boolean; onClose: () => void }) {
  const { t, language } = useSettings();
  const [poster, setPoster] = useState(false);
  const close = () => {
    setPoster(false);
    onClose();
  };
  const shareLink = () => {
    const url = bookUrl(book.id);
    const message = `${displayTitle(book, language === "ar")} — ${displayAuthor(book, language === "ar")}`;
    void Share.share(Platform.OS === "ios" ? { message, url } : { message: `${message}\n${url}` }).catch(() => {});
  };
  return (
    <Sheet visible={visible} onClose={close} title={poster ? t("sharePoster") : t("shareBook")}>
      {poster ? (
        <SharePoster book={book} />
      ) : (
        <View style={{ gap: 10, paddingTop: 8 }}>
          <Option icon="image" label={t("sharePoster")} detail={t("sharePosterHelp")} main onPress={() => setPoster(true)} />
          <Option icon="link" label={t("shareLink")} detail={t("shareLinkHelp")} onPress={shareLink} />
        </View>
      )}
    </Sheet>
  );
}

function Option({ icon, label, detail, main, onPress }: { icon: IconName; label: string; detail: string; main?: boolean; onPress: () => void }) {
  const { isRTL } = useSettings();
  const theme = useAppTheme();
  const fg = main ? theme.accentText : theme.text;
  const align = { textAlign: isRTL ? "right" : "left" } as const;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.option, { flexDirection: rowDir(isRTL), backgroundColor: main ? theme.accent : "transparent", borderColor: main ? theme.accent : theme.line, opacity: pressed ? 0.8 : 1 }]}>
      <Ionicons name={icon} size={24} color={main ? theme.accentText : theme.accent} />
      <View style={{ flex: 1 }}>
        <Text style={[type.label, { color: fg }, align]}>{label}</Text>
        <Text style={[type.caption, { color: main ? theme.accentText : theme.muted, marginTop: 1 }, align]}>{detail}</Text>
      </View>
      <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={18} color={main ? theme.accentText : theme.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: { minHeight: 68, alignItems: "center", gap: 14, paddingHorizontal: 18, paddingVertical: 12, borderRadius: radius.md, borderWidth: 1 },
});
