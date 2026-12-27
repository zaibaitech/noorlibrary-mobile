import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Link } from "expo-router";
import type { CatalogBook } from "../api/types";
import { BookCover } from "./BookCover";
import { useSettings } from "../state/AppProviders";
import { useAppTheme } from "../theme/useAppTheme";

export function BookBadge({ book, owned }: { book: Pick<CatalogBook, "paid">; owned?: boolean }) {
  const { t } = useSettings();
  const theme = useAppTheme();
  const label = owned ? t("owned") : book.paid ? t("paid") : t("free");
  return (
    <View style={[styles.badge, { backgroundColor: book.paid && !owned ? theme.sunken : theme.accent }]}>
      <Text style={[styles.badgeText, { color: book.paid && !owned ? theme.gold : theme.accentText }]}>{label}</Text>
    </View>
  );
}

export function displayTitle(book: Pick<CatalogBook, "title" | "titleAr">, arabic: boolean) {
  return arabic && book.titleAr ? book.titleAr : book.title;
}

/** Vertical card for horizontal rows. */
export function BookTile({ book, owned }: { book: CatalogBook; owned?: boolean }) {
  const { language, isRTL } = useSettings();
  const theme = useAppTheme();
  const title = displayTitle(book, language === "ar");
  return (
    <Link href={{ pathname: "/book/[id]", params: { id: book.id } }} asChild>
      <Pressable style={styles.tile} accessibilityRole="button" accessibilityLabel={title}>
        <BookCover book={book} width={112} preferArabic={language === "ar"} />
        <Text style={[styles.tileTitle, { color: theme.text }, isRTL && styles.rtlText]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[styles.tileAuthor, { color: theme.muted }, isRTL && styles.rtlText]} numberOfLines={1}>
          {language === "ar" && book.authorAr ? book.authorAr : book.author}
        </Text>
        <BookBadge book={book} owned={owned ?? book.owned} />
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
      <Pressable style={[styles.row, { borderColor: theme.line, flexDirection: isRTL ? "row-reverse" : "row" }]} accessibilityRole="button">
        <BookCover book={book} width={64} preferArabic={language === "ar"} />
        <View style={styles.rowBody}>
          <Text style={[styles.rowTitle, { color: theme.text }, isRTL && styles.rtlText]} numberOfLines={2}>
            {title}
          </Text>
          <Text style={[styles.tileAuthor, { color: theme.muted }, isRTL && styles.rtlText]} numberOfLines={1}>
            {subtitle ?? (language === "ar" && book.authorAr ? book.authorAr : book.author)}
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
  tile: { width: 112, marginEnd: 14 },
  tileTitle: { fontSize: 13, fontWeight: "600", marginTop: 6 },
  tileAuthor: { fontSize: 12, marginTop: 2 },
  rtlText: { textAlign: "right", writingDirection: "rtl" },
  badge: { alignSelf: "flex-start", borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, marginTop: 6 },
  badgeText: { fontSize: 11, fontWeight: "600" },
  row: { alignItems: "center", paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, gap: 12 },
  rowBody: { flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: "600" },
  progressWrap: { marginTop: 6, gap: 4 },
  progressTrack: { height: 5, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: 5, borderRadius: 3 },
});
