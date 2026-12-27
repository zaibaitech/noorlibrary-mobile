import React, { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Link, useFocusEffect } from "expo-router";
import { useCatalog, useMyLibrary } from "../../src/hooks/useCatalog";
import { getAllProgress, getOpenedBooks, type OpenedBook, type ReadingProgress } from "../../src/storage/localStore";
import { BookShelf, Notice } from "../../src/components/Section";
import { BookCover } from "../../src/components/BookCover";
import { displayTitle } from "../../src/components/BookCard";
import { useSettings } from "../../src/state/AppProviders";
import { useAppTheme } from "../../src/theme/useAppTheme";
import { SUBJECT_LABELS } from "../../src/i18n/strings";
import { brand } from "../../src/theme/colors";

export default function HomeScreen() {
  const { t, language, isRTL } = useSettings();
  const theme = useAppTheme();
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

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={reload} tintColor={theme.accent} />}
    >
      <View style={[styles.hero, { backgroundColor: brand.green }]}>
        <Text style={[styles.heroTitle, isRTL && styles.rtl]}>{t("appName")}</Text>
        <Text style={[styles.heroTag, isRTL && styles.rtl]}>{t("tagline")}</Text>
      </View>

      {last ? (
        <Link href={{ pathname: "/reader/[id]", params: { id: last.bookId, edition: lastProgress?.edition ?? last.edition, unit: lastProgress?.unitId ?? "" } }} asChild>
          <Pressable style={[styles.continue, { backgroundColor: theme.surface, borderColor: theme.line, flexDirection: isRTL ? "row-reverse" : "row" }]} accessibilityRole="button">
            <BookCover book={{ title: last.title, titleAr: last.titleAr, coverUrl: last.coverUrl, author: last.author ?? "" }} width={56} preferArabic={language === "ar"} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.continueLabel, { color: theme.gold }, isRTL && styles.rtl]}>{t("continueReading")}</Text>
              <Text style={[styles.continueTitle, { color: theme.text }, isRTL && styles.rtl]} numberOfLines={2}>
                {displayTitle(last, language === "ar")}
              </Text>
              <View style={[styles.track, { backgroundColor: theme.sunken }]}>
                <View style={[styles.fill, { width: `${lastProgress?.percent ?? 0}%`, backgroundColor: theme.accent }]} />
              </View>
              <Text style={[{ color: theme.muted, fontSize: 12, marginTop: 4 }, isRTL && styles.rtl]}>
                {Math.round(lastProgress?.percent ?? 0)}% {t("percentRead")}
              </Text>
            </View>
            <Text style={{ color: theme.accent, fontWeight: "700" }}>{t("continueAction")}</Text>
          </Pressable>
        </Link>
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
  hero: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 20 },
  heroTitle: { color: "#f4e7c8", fontSize: 26, fontWeight: "700" },
  heroTag: { color: brand.gold, marginTop: 4, fontSize: 14 },
  rtl: { textAlign: "right", writingDirection: "rtl" },
  continue: { marginHorizontal: 16, marginTop: 16, padding: 12, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, alignItems: "center", gap: 12 },
  continueLabel: { fontSize: 12, fontWeight: "700", textTransform: "uppercase" },
  continueTitle: { fontSize: 16, fontWeight: "600", marginTop: 2 },
  track: { height: 5, borderRadius: 3, marginTop: 8, overflow: "hidden" },
  fill: { height: 5 },
});
