import React from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Link } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import type { CatalogBook } from "../api/types";
import { BookCover } from "./BookCover";
import { useSettings } from "../state/AppProviders";
import { useAppTheme } from "../theme/useAppTheme";
import { hasArabic } from "../lib/search";

export function BookBadge({ book, owned, align = "start" }: { book: Pick<CatalogBook, "paid">; owned?: boolean; align?: "start" | "end" }) {
  const { t } = useSettings();
  const theme = useAppTheme();
  const label = owned ? t("owned") : book.paid ? t("paid") : t("free");
  const paidLook = book.paid && !owned;
  return (
    <View
      style={[
        styles.badge,
        { alignSelf: align === "end" ? "flex-end" : "flex-start" },
        paidLook ? { backgroundColor: "transparent", borderColor: theme.gold } : { backgroundColor: "transparent", borderColor: theme.accent },
      ]}
    >
      <Text style={[styles.badgeText, { color: paidLook ? theme.gold : theme.accent }]}>{label}</Text>
    </View>
  );
}

export function displayTitle(book: Pick<CatalogBook, "title" | "titleAr">, arabic: boolean) {
  return arabic && book.titleAr ? book.titleAr : book.title;
}

function displayAuthor(book: Pick<CatalogBook, "author" | "authorAr">, arabic: boolean) {
  return arabic && book.authorAr ? book.authorAr : book.author;
}

/** Text direction for a string: Arabic strings are laid out right-to-left so they don't clip at the edges. */
export function scriptStyle(text: string | undefined) {
  return text && hasArabic(text) ? styles.rtlText : styles.ltrText;
}

const GRID_GAP = 14;
const GRID_PADDING = 16;

/** Width of one column in the 2-column bookstore grid. */
export function useGridColumnWidth() {
  const { width } = useWindowDimensions();
  return Math.floor((width - GRID_PADDING * 2 - GRID_GAP) / 2);
}

export const gridMetrics = { gap: GRID_GAP, padding: GRID_PADDING };

/** Vertical card for horizontal shelves. */
export function BookTile({ book, owned }: { book: CatalogBook; owned?: boolean }) {
  const { language } = useSettings();
  const theme = useAppTheme();
  const title = displayTitle(book, language === "ar");
  const author = displayAuthor(book, language === "ar");
  const arabicTitle = hasArabic(title);
  return (
    <Link href={{ pathname: "/book/[id]", params: { id: book.id } }} asChild>
      <Pressable style={styles.tile} accessibilityRole="button" accessibilityLabel={title}>
        <BookCover book={book} width={112} preferArabic={language === "ar"} elevated />
        <Text style={[styles.tileTitle, { color: theme.text }, scriptStyle(title), arabicTitle && styles.tileTitleArabic]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[styles.tileAuthor, { color: theme.muted }, scriptStyle(author)]} numberOfLines={1}>
          {author}
        </Text>
        <View style={styles.tileBadge}>
          <BookBadge book={book} owned={owned ?? book.owned} align={arabicTitle ? "end" : "start"} />
        </View>
      </Pressable>
    </Link>
  );
}

/** Kindle / Apple Books style cell for the 2-column Library grid. */
export function BookGridItem({ book, owned, width }: { book: CatalogBook; owned?: boolean; width: number }) {
  const { language } = useSettings();
  const theme = useAppTheme();
  const title = displayTitle(book, language === "ar");
  const author = displayAuthor(book, language === "ar");
  const coverWidth = Math.round(width * 0.72);
  return (
    <Link href={{ pathname: "/book/[id]", params: { id: book.id } }} asChild>
      <Pressable
        style={StyleSheet.flatten([styles.gridItem, { width, backgroundColor: theme.surface, borderColor: theme.line }])}
        accessibilityRole="button"
        accessibilityLabel={title}
      >
        <View style={styles.gridCover}>
          <BookCover book={book} width={coverWidth} preferArabic={language === "ar"} elevated />
        </View>
        <Text style={[styles.gridTitle, { color: theme.text }, scriptStyle(title)]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[styles.gridAuthor, { color: theme.muted }, scriptStyle(author)]} numberOfLines={1}>
          {author}
        </Text>
        <View style={styles.gridBadge}>
          <BookBadge book={book} owned={owned ?? book.owned} align={hasArabic(title) ? "end" : "start"} />
        </View>
      </Pressable>
    </Link>
  );
}

/** Horizontal card for My Books: cover, title/author/progress, resume chevron. */
export function MyBookCard({ book, owned, percent }: { book: CatalogBook; owned?: boolean; percent?: number }) {
  const { language, isRTL, t } = useSettings();
  const theme = useAppTheme();
  const title = displayTitle(book, language === "ar");
  const author = displayAuthor(book, language === "ar");
  const pct = Math.max(0, Math.min(100, Math.round(percent ?? 0)));
  return (
    <Link href={{ pathname: "/book/[id]", params: { id: book.id } }} asChild>
      <Pressable
        style={StyleSheet.flatten([styles.myCard, { backgroundColor: theme.surface, borderColor: theme.line, flexDirection: isRTL ? "row-reverse" : "row" }])}
        accessibilityRole="button"
        accessibilityLabel={title}
      >
        <BookCover book={book} width={62} preferArabic={language === "ar"} elevated />
        <View style={styles.myBody}>
          <Text style={[styles.myTitle, { color: theme.text }, scriptStyle(title)]} numberOfLines={2}>
            {title}
          </Text>
          {author ? (
            <Text style={[styles.myAuthor, { color: theme.muted }, scriptStyle(author)]} numberOfLines={1}>
              {author}
            </Text>
          ) : null}
          {typeof percent === "number" ? (
            <View style={styles.myProgress}>
              <View style={[styles.progressTrack, { backgroundColor: theme.sunken, flex: 1 }]}>
                <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: theme.accent }]} />
              </View>
              <Text style={[styles.myPercent, { color: theme.muted }]}>
                {pct}% {t("percentRead")}
              </Text>
            </View>
          ) : (
            <View style={{ marginTop: 8 }}>
              <BookBadge book={book} owned={owned ?? book.owned} />
            </View>
          )}
        </View>
        <View style={[styles.resume, { backgroundColor: theme.sunken }]}>
          <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={18} color={theme.accent} />
        </View>
      </Pressable>
    </Link>
  );
}

/** Horizontal row item for lists, with optional progress. */
export function BookRow({ book, owned, percent, subtitle }: { book: CatalogBook; owned?: boolean; percent?: number; subtitle?: string }) {
  const { language, isRTL, t } = useSettings();
  const theme = useAppTheme();
  const title = displayTitle(book, language === "ar");
  return (
    <Link href={{ pathname: "/book/[id]", params: { id: book.id } }} asChild>
      <Pressable
        style={StyleSheet.flatten([styles.row, { borderColor: theme.line, flexDirection: isRTL ? "row-reverse" : "row" }])}
        accessibilityRole="button"
      >
        <BookCover book={book} width={64} preferArabic={language === "ar"} />
        <View style={styles.rowBody}>
          <Text style={[styles.rowTitle, { color: theme.text }, scriptStyle(title)]} numberOfLines={2}>
            {title}
          </Text>
          <Text style={[styles.tileAuthor, { color: theme.muted }, scriptStyle(subtitle ?? book.author)]} numberOfLines={1}>
            {subtitle ?? displayAuthor(book, language === "ar")}
          </Text>
          {typeof percent === "number" ? (
            <View style={styles.progressWrap}>
              <View style={[styles.progressTrack, { backgroundColor: theme.sunken }]}>
                <View style={[styles.progressFill, { width: `${Math.max(0, Math.min(100, percent))}%`, backgroundColor: theme.accent }]} />
              </View>
              <Text style={[styles.tileAuthor, { color: theme.muted }]}>
                {Math.round(percent)}% {t("percentRead")}
              </Text>
            </View>
          ) : (
            <BookBadge book={book} owned={owned ?? book.owned} />
          )}
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  tile: { width: 112, marginEnd: 16 },
  tileTitle: { fontSize: 13, lineHeight: 18, fontWeight: "600", marginTop: 8, width: "100%", includeFontPadding: false },
  tileTitleArabic: { fontSize: 15, lineHeight: 24 },
  tileAuthor: { fontSize: 12, lineHeight: 17, marginTop: 2, width: "100%", includeFontPadding: false },
  tileBadge: { marginTop: 8 },
  rtlText: { textAlign: "right", writingDirection: "rtl" },
  ltrText: { textAlign: "left", writingDirection: "ltr" },
  badge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, borderWidth: StyleSheet.hairlineWidth },
  badgeText: { fontSize: 11, lineHeight: 15, fontWeight: "600", includeFontPadding: false },
  gridItem: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 10, paddingTop: 14, paddingBottom: 12 },
  gridCover: { alignItems: "center", marginBottom: 12 },
  gridTitle: { fontSize: 14, lineHeight: 19, fontWeight: "600", width: "100%", minHeight: 38, includeFontPadding: false },
  gridAuthor: { fontSize: 12, lineHeight: 17, marginTop: 3, width: "100%", includeFontPadding: false },
  gridBadge: { marginTop: 10 },
  myCard: { alignItems: "center", gap: 14, padding: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, marginBottom: 12 },
  myBody: { flex: 1 },
  myTitle: { fontSize: 15, lineHeight: 20, fontWeight: "600", width: "100%", includeFontPadding: false },
  myAuthor: { fontSize: 12, lineHeight: 17, marginTop: 3, width: "100%", includeFontPadding: false },
  myProgress: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  myPercent: { fontSize: 12, includeFontPadding: false },
  resume: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  row: { alignItems: "center", paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, gap: 12 },
  rowBody: { flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: "600" },
  progressWrap: { marginTop: 6, gap: 4 },
  progressTrack: { height: 5, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: 5, borderRadius: 3 },
});
