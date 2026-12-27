import React, { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useCatalog, useMyLibrary } from "../../src/hooks/useCatalog";
import { getAllProgress, getOpenedBooks, type OpenedBook, type ReadingProgress } from "../../src/storage/localStore";
import { BookShelf, Notice } from "../../src/components/Section";
import { BookCover } from "../../src/components/BookCover";
import { displayTitle, scriptStyle } from "../../src/components/BookCard";
import { useSettings } from "../../src/state/AppProviders";
import { useAppTheme } from "../../src/theme/useAppTheme";
import { SUBJECT_LABELS } from "../../src/i18n/strings";
import { brand } from "../../src/theme/colors";

export default function HomeScreen() {
  const { t, language, isRTL } = useSettings();
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { books, source, loading, reload } = useCatalog();
  const { entries } = useMyLibrary();
  const [opened, setOpened] = useState<OpenedBook[]>([]);
  const [progress, setProgress] = useState<Record<string, ReadingProgress>>({});

  useFocusEffect(
    useCallback(() => {
      void getOpenedBooks().then(setOpened);
      void getAllProgress().then(setProgress);
    }, []),
  );

  const ownedIds = new Set(entries.map((e) => e.bookId));
  const last = opened[0];
  const lastProgress = last ? progress[last.bookId] : undefined;
  const readable = books.filter((b) => b.readable);
  const featured = readable.filter((b) => b.featured);
  const featuredList = featured.length ? featured : readable.filter((b) => !b.id.startsWith("pub-"));
  const dated = readable.filter((b) => b.publishedAt);
  const newBooks = dated.length ? [...dated].sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "")) : readable.filter((b) => b.id.startsWith("pub-"));
  const subjects = Object.keys(SUBJECT_LABELS).filter((s) => readable.some((b) => b.subjects.includes(s)));

  const lastTitle = last ? displayTitle(last, language === "ar") : "";
  const pct = Math.max(0, Math.min(100, Math.round(lastProgress?.percent ?? 0)));
  const pillBg = theme.dark ? theme.accent : brand.green;
  const pillFg = theme.dark ? theme.accentText : "#faf7f0";

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={reload} tintColor={theme.accent} />}
    >
      {/* Single bookstore header (the tab header is hidden on Home). */}
      <View style={[styles.header, { paddingTop: insets.top + 12, flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.brandTitle, { color: theme.dark ? theme.text : brand.green }, isRTL && styles.rtl]} accessibilityRole="header">
            {t("appName")}
          </Text>
          <Text style={[styles.brandTag, { color: theme.muted }, isRTL && styles.rtl]}>{t("tagline")}</Text>
        </View>
        <Pressable
          onPress={() => router.push("/library")}
          accessibilityRole="button"
          accessibilityLabel={t("search")}
          style={[styles.searchBtn, { backgroundColor: theme.surface, borderColor: theme.line }]}
        >
          <Ionicons name="search" size={21} color={theme.dark ? theme.accent : brand.green} />
        </Pressable>
      </View>

      {last ? (
        <Pressable
          onPress={() =>
            router.push({ pathname: "/reader/[id]", params: { id: last.bookId, edition: lastProgress?.edition ?? last.edition, unit: lastProgress?.unitId ?? "" } })
          }
          style={[styles.continue, { backgroundColor: theme.surface, borderColor: theme.line, flexDirection: isRTL ? "row-reverse" : "row" }]}
          accessibilityRole="button"
          accessibilityLabel={`${t("continueReading")}: ${lastTitle}`}
        >
          <BookCover book={{ title: last.title, titleAr: last.titleAr, coverUrl: last.coverUrl, author: last.author ?? "" }} width={72} preferArabic={language === "ar"} elevated />
          <View style={styles.continueBody}>
            <Text style={[styles.continueLabel, { color: theme.gold }, isRTL && styles.rtl]}>{t("continueReading")}</Text>
            <Text style={[styles.continueTitle, { color: theme.text }, scriptStyle(lastTitle)]} numberOfLines={2}>
              {lastTitle}
            </Text>
            {last.author ? (
              <Text style={[styles.continueAuthor, { color: theme.muted }, scriptStyle(last.author)]} numberOfLines={1}>
                {last.author}
              </Text>
            ) : null}
            <View style={[styles.progressRow, isRTL && { flexDirection: "row-reverse" }]}>
              <View style={[styles.track, { backgroundColor: theme.sunken }]}>
                <View style={[styles.fill, { width: `${pct}%`, backgroundColor: theme.accent }]} />
              </View>
              <Text style={[styles.percent, { color: theme.muted }]}>
                {pct}% {t("percentRead")}
              </Text>
            </View>
            <View style={[styles.pill, { backgroundColor: pillBg, alignSelf: isRTL ? "flex-end" : "flex-start" }]}>
              <Text style={[styles.pillText, { color: pillFg }]}>{t("continueAction")}</Text>
              <Ionicons name={isRTL ? "arrow-back" : "arrow-forward"} size={14} color={pillFg} />
            </View>
          </View>
        </Pressable>
      ) : null}

      {source === "fallback" ? <Notice text={t("offlineNotice")} /> : null}
      {loading && !books.length ? <ActivityIndicator style={{ marginTop: 30 }} color={theme.accent} /> : null}

      <BookShelf title={t("featured")} books={featuredList} ownedIds={ownedIds} />
      <BookShelf title={t("newBooks")} books={newBooks} ownedIds={ownedIds} />
      <BookShelf title={t("freeBooks")} books={readable.filter((b) => !b.paid)} ownedIds={ownedIds} />
      <BookShelf title={t("paidBooks")} books={readable.filter((b) => b.paid)} ownedIds={ownedIds} />
      {subjects.map((subject) => (
        <BookShelf
          key={subject}
          title={SUBJECT_LABELS[subject][language]}
          books={readable.filter((b) => b.subjects.includes(subject))}
          ownedIds={ownedIds}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 6, alignItems: "center", gap: 12 },
  brandTitle: { fontSize: 26, lineHeight: 32, fontWeight: "700", fontFamily: "Literata_600SemiBold" },
  brandTag: { marginTop: 2, fontSize: 13, lineHeight: 18 },
  searchBtn: { width: 42, height: 42, borderRadius: 21, borderWidth: StyleSheet.hairlineWidth, alignItems: "center", justifyContent: "center" },
  rtl: { textAlign: "right", writingDirection: "rtl" },
  continue: {
    marginHorizontal: 16,
    marginTop: 16,
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    gap: 14,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  continueBody: { flex: 1 },
  continueLabel: { fontSize: 11, lineHeight: 15, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8, includeFontPadding: false },
  continueTitle: { fontSize: 16, lineHeight: 22, fontWeight: "600", marginTop: 4, width: "100%", includeFontPadding: false },
  continueAuthor: { fontSize: 12, lineHeight: 17, marginTop: 2, width: "100%", includeFontPadding: false },
  progressRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  track: { flex: 1, height: 5, borderRadius: 3, overflow: "hidden" },
  fill: { height: 5, borderRadius: 3 },
  percent: { fontSize: 12, includeFontPadding: false },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 18, minHeight: 34 },
  pillText: { fontSize: 13, lineHeight: 18, fontWeight: "700", includeFontPadding: false },
});
