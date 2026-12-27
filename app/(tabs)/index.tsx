import React from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { CatalogBook } from "../../src/api/types";
import { useReading, isFinished } from "../../src/hooks/useReading";
import { usePullToRefresh } from "../../src/hooks/usePullToRefresh";
import { homeShelves, type Shelf } from "../../src/lib/curation";
import { BrandHeader } from "../../src/components/BrandHeader";
import { BookCover } from "../../src/components/BookCover";
import { BookShelf, displayAuthor, displayTitle } from "../../src/components/BookCard";
import { ReadingPath } from "../../src/components/ReadingPath";
import { StaleNotice } from "../../src/components/StaleNotice";
import { ProgressBar, SearchButton, SectionHeader } from "../../src/components/ui";
import { useSettings } from "../../src/state/AppProviders";
import { useLibrary } from "../../src/state/LibraryProvider";
import type { OpenedBook, ReadingProgress } from "../../src/storage/localStore";
import { useAppTheme } from "../../src/theme/useAppTheme";
import { GUTTER, radius, rowDir } from "../../src/theme/layout";
import { textStyle, type } from "../../src/theme/type";
import type { StringKey } from "../../src/i18n/strings";

const SHELF_TITLES: Record<Shelf["id"], StringKey> = {
  senegambia: "shelfSenegambia",
  quran: "shelfQuran",
  hadith: "shelfHadith",
  classics: "shelfClassics",
  more: "shelfMore",
};

export default function HomeScreen() {
  const { t } = useSettings();
  const theme = useAppTheme();
  const router = useRouter();
  const { books } = useLibrary();
  const { pulling, pull } = usePullToRefresh();
  const { opened, progress } = useReading();

  const reading = opened.filter((o) => !isFinished(progress[o.bookId]));
  const [last, ...others] = reading;
  const byId = new Map(books.map((b) => [b.id, b]));
  const also = others.flatMap((o) => byId.get(o.bookId) ?? []).slice(0, 10);

  const seeAll = (id: Shelf["id"]) => {
    if (id === "senegambia") router.push({ pathname: "/author/[id]", params: { id: "omar-ceesay" } });
    else router.push({ pathname: "/browse", params: id === "classics" ? { price: "free" } : id === "more" ? {} : { subject: id } });
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <BrandHeader />
      <ScrollView
        contentContainerStyle={{ paddingTop: 16, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={theme.accent} />}
      >
        <SearchButton onPress={() => router.push({ pathname: "/browse", params: { focus: String(Date.now()) } })} />
        <StaleNotice />
        {last ? <ContinueCard book={last} place={progress[last.bookId]} current={byId.get(last.bookId)} /> : null}
        <BookShelf title={t("alsoReading")} books={also} progress={progress} />

        <SectionHeader title={t("pathTitle")} />
        <ReadingPath books={books} progress={progress} />

        {homeShelves(books).map((shelf) => (
          <BookShelf key={shelf.id} title={t(SHELF_TITLES[shelf.id])} books={shelf.books} action={shelf.books.length > 3 ? t("seeAll") : undefined} onAction={() => seeAll(shelf.id)} />
        ))}
      </ScrollView>
    </View>
  );
}

function ContinueCard({ book, place, current }: { book: OpenedBook; place?: ReadingProgress; current?: CatalogBook }) {
  const { t, language, isRTL } = useSettings();
  const theme = useAppTheme();
  const router = useRouter();
  const shown = current ?? { ...book, author: book.author ?? "" };
  const title = displayTitle(shown, language === "ar");
  const author = displayAuthor(shown, language === "ar");
  const pct = Math.round(place?.percent ?? 0);
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/reader/[id]", params: { id: book.bookId, edition: place?.edition ?? book.edition } })}
      style={({ pressed }) => [styles.hero, { backgroundColor: theme.hero, flexDirection: rowDir(isRTL), opacity: pressed ? 0.92 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`${t("continueReading")}: ${title}, ${pct}% ${t("percentRead")}`}
    >
      <BookCover book={shown} width={104} preferArabic={language === "ar"} />
      <View style={styles.heroBody}>
        <Text style={[type.caption, { color: theme.heroGold, fontWeight: "700", textAlign: isRTL ? "right" : "left" }]}>{t("continueReading")}</Text>
        <Text style={[textStyle("heading", title, undefined, isRTL), { color: theme.heroText, marginTop: 4 }]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[textStyle("caption", author, undefined, isRTL), { color: theme.heroMuted, marginTop: 2 }]} numberOfLines={1}>
          {author}
        </Text>
        <View style={{ flex: 1, minHeight: 12 }} />
        <ProgressBar percent={pct} color={theme.heroGold} track="rgba(255,255,255,0.18)" />
        <View style={[styles.heroFoot, { flexDirection: rowDir(isRTL) }]}>
          <Text style={[type.caption, { color: theme.heroMuted }]}>
            {pct}% {t("percentRead")}
          </Text>
          <View style={[styles.go, { backgroundColor: theme.heroGold }]}>
            <Ionicons name={isRTL ? "arrow-back" : "arrow-forward"} size={20} color="#1d2a20" />
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { marginHorizontal: GUTTER, marginTop: 18, padding: 16, borderRadius: radius.lg, gap: 16 },
  heroBody: { flex: 1 },
  heroFoot: { alignItems: "center", justifyContent: "space-between", marginTop: 8 },
  go: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
