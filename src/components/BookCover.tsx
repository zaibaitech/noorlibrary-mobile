import React, { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import type { CatalogBook } from "../api/types";
import { brand } from "../theme/colors";
import { hasArabic } from "../lib/search";

export function BookCover({ book, width = 110, preferArabic = false }: { book: Pick<CatalogBook, "title" | "titleAr" | "coverUrl" | "author">; width?: number; preferArabic?: boolean }) {
  const [failed, setFailed] = useState(false);
  const height = Math.round(width * 1.5);
  if (book.coverUrl && !failed) {
    return <Image source={{ uri: book.coverUrl }} style={[styles.cover, { width, height }]} onError={() => setFailed(true)} accessibilityLabel={book.title} />;
  }
  const title = preferArabic && book.titleAr ? book.titleAr : book.title;
  return (
    <View style={[styles.cover, styles.fallback, { width, height }]}>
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
  fallback: { padding: 10, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: brand.gold },
  fallbackTitle: { color: "#f4e7c8", fontSize: 13, textAlign: "center", fontWeight: "600" },
  arabic: { fontFamily: "ScheherazadeNew_700Bold", fontSize: 17, lineHeight: 28 },
  rule: { height: 1, width: "50%", backgroundColor: brand.gold, marginVertical: 8 },
  fallbackAuthor: { color: brand.gold, fontSize: 10, textAlign: "center" },
});
