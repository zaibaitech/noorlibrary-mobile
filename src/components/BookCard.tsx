import React from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { CatalogBook } from "../api/types";
import { BookCover } from "./BookCover";
import { ProgressBar, SectionHeader } from "./ui";
import { useSettings } from "../state/AppProviders";
import { useLibrary } from "../state/LibraryProvider";
import { useAppTheme } from "../theme/useAppTheme";
import { GUTTER } from "../theme/layout";
import { textStyle, type } from "../theme/type";

export function displayTitle(book: Pick<CatalogBook, "title" | "titleAr">, arabic: boolean) {
  return arabic && book.titleAr ? book.titleAr : book.title;
}

export function displayAuthor(book: { author?: string; authorAr?: string }, arabic: boolean) {
  return (arabic && book.authorAr ? book.authorAr : book.author) ?? "";
}

export function useOpenBook() {
  const router = useRouter();
  return (id: string) => router.push({ pathname: "/book/[id]", params: { id } });
}

/** One quiet word under a cover: Free, Paid, On your account, or that it is on the device. */
export function AccessLabel({ book }: { book: CatalogBook }) {
  const { t, isRTL } = useSettings();
  const theme = useAppTheme();
  const { ownedIds, savedIds } = useLibrary();
  const owned = ownedIds.has(book.id);
  const label = book.readable === false ? t("comingSoon") : owned ? t("owned") : book.paid ? t("paid") : t("free");
  return (
    <View style={[styles.access, { justifyContent: isRTL ? "flex-end" : "flex-start" }]}>
      <Text style={[styles.accessText, { color: book.paid && !owned ? theme.gold : theme.accent }]}>{label}</Text>
      {savedIds.has(book.id) ? <Ionicons name="arrow-down-circle" size={14} color={theme.accent} accessibilityLabel={t("onDevice")} /> : null}
    </View>
  );
}

/** Cover with title and author under it, used on shelves and in grids. */
export function BookTile({ book, width, percent, onPress, onLongPress }: { book: CatalogBook; width: number; percent?: number; onPress?: () => void; onLongPress?: () => void }) {
  const { language, isRTL, t } = useSettings();
  const theme = useAppTheme();
  const open = useOpenBook();
  const title = displayTitle(book, language === "ar");
  const author = displayAuthor(book, language === "ar");
  return (
    <Pressable
      style={({ pressed }) => ({ width, opacity: pressed ? 0.75 : 1 })}
      onPress={onPress ?? (() => open(book.id))}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${author}${percent !== undefined ? `, ${Math.round(percent)}% ${t("percentRead")}` : ""}`}
    >
      <BookCover book={book} width={width} preferArabic={language === "ar"} />
      <Text style={[textStyle("bookTitle", title, undefined, isRTL), { color: theme.text, marginTop: 10 }]} numberOfLines={2}>
        {title}
      </Text>
      <Text style={[textStyle("caption", author, undefined, isRTL), { color: theme.muted, marginTop: 2 }]} numberOfLines={1}>
        {author}
      </Text>
      {percent !== undefined ? (
        <View style={{ marginTop: 8 }}>
          <ProgressBar percent={percent} />
        </View>
      ) : (
        <AccessLabel book={book} />
      )}
    </Pressable>
  );
}

export function BookShelf({ title, books, action, onAction, progress }: { title: string; books: CatalogBook[]; action?: string; onAction?: () => void; progress?: Record<string, { percent: number }> }) {
  const { isRTL } = useSettings();
  if (!books.length) return null;
  return (
    <View>
      <SectionHeader title={title} action={action} onAction={onAction} />
      <FlatList
        horizontal
        inverted={isRTL}
        data={books}
        keyExtractor={(b) => b.id}
        showsHorizontalScrollIndicator={false}
        // Room for the cover shadows, which Android would otherwise clip.
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: 6, gap: 18 }}
        renderItem={({ item }) => <BookTile book={item} width={124} percent={progress?.[item.id]?.percent} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  access: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 4 },
  accessText: { ...type.caption, fontWeight: "600" },
});
