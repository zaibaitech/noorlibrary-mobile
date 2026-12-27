import React from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import type { CatalogBook } from "../api/types";
import { BookTile } from "./BookCard";
import { useSettings } from "../state/AppProviders";
import { useAppTheme } from "../theme/useAppTheme";

export function BookShelf({ title, books, ownedIds }: { title: string; books: CatalogBook[]; ownedIds?: Set<string> }) {
  const { isRTL } = useSettings();
  const theme = useAppTheme();
  if (!books.length) return null;
  return (
    <View style={styles.section}>
      <Text style={[styles.heading, { color: theme.text }, isRTL && styles.rtl]} accessibilityRole="header">
        {title}
      </Text>
      <FlatList
        horizontal
        inverted={isRTL}
        data={books}
        keyExtractor={(b) => b.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rowContent}
        renderItem={({ item }) => <BookTile book={item} owned={ownedIds?.has(item.id) || item.owned} />}
      />
    </View>
  );
}

export function Notice({ text }: { text: string }) {
  const theme = useAppTheme();
  const { isRTL } = useSettings();
  return (
    <View style={[styles.notice, { backgroundColor: theme.sunken, borderColor: theme.line }]}>
      <Text style={[{ color: theme.muted, fontSize: 13 }, isRTL && styles.rtl]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 22 },
  heading: { fontSize: 19, fontWeight: "700", marginBottom: 10, paddingHorizontal: 16 },
  rtl: { textAlign: "right", writingDirection: "rtl" },
  rowContent: { paddingHorizontal: 16 },
  notice: { marginHorizontal: 16, marginTop: 12, padding: 10, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth },
});
