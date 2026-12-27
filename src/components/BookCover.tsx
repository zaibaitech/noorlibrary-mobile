import React, { useState } from "react";
import { Image, Platform, StyleSheet, Text, View } from "react-native";
import type { CatalogBook } from "../api/types";
import { brand } from "../theme/colors";
import { hasArabic } from "../lib/search";

export function BookCover({
  book,
  width = 110,
  preferArabic = false,
  elevated = false,
}: {
  book: Pick<CatalogBook, "title" | "titleAr" | "coverUrl" | "author">;
  width?: number;
  preferArabic?: boolean;
  elevated?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const height = Math.round(width * 1.5);
  const shadow = elevated ? styles.shadow : null;
  if (book.coverUrl && !failed) {
    return <Image source={{ uri: book.coverUrl }} style={[styles.cover, shadow, { width, height }]} onError={() => setFailed(true)} accessibilityLabel={book.title} />;
  }
  const title = preferArabic && book.titleAr ? book.titleAr : book.title;
  return (
    <View style={[styles.cover, styles.fallback, shadow, { width, height }]}>
      <Text style={[styles.fallbackTitle, hasArabic(title) && styles.arabic]} numberOfLines={5}>
        {title}
      </Text>
      <View style={styles.rule} />
      <Text style={styles.fallbackAuthor} numberOfLines={2}>
        {book.author}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { borderRadius: 6, backgroundColor: brand.green },
  shadow: {
    ...Platform.select({
      android: { elevation: 4 },
      default: { shadowColor: "#000", shadowOpacity: 0.22, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
    }),
  },
  fallback: { padding: 10, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: brand.gold },
  fallbackTitle: { color: "#f4e7c8", fontSize: 13, textAlign: "center", fontWeight: "600" },
  arabic: { fontFamily: "ScheherazadeNew_700Bold", fontSize: 17, lineHeight: 28 },
  rule: { height: 1, width: "50%", backgroundColor: brand.gold, marginVertical: 8 },
  fallbackAuthor: { color: brand.gold, fontSize: 10, textAlign: "center" },
});
