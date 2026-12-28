import React, { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View, type TextInput } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { BookTile } from "../../src/components/BookCard";
import { ChipRow, Segmented } from "../../src/components/Chips";
import { StaleNotice } from "../../src/components/StaleNotice";
import { Button, EmptyState, IconButton, ListRow, ScreenHeader, SearchField, Sheet } from "../../src/components/ui";
import { usePullToRefresh } from "../../src/hooks/usePullToRefresh";
import { SUBJECT_LABELS } from "../../src/i18n/strings";
import { listAuthors, sortBooks, type SortKey } from "../../src/lib/curation";
import { matchesQuery } from "../../src/lib/search";
import { useSettings } from "../../src/state/AppProviders";
import { useLibrary } from "../../src/state/LibraryProvider";
import { GUTTER, rowDir, useGrid } from "../../src/theme/layout";
import { type } from "../../src/theme/type";
import { useAppTheme } from "../../src/theme/useAppTheme";

type PriceFilter = "all" | "free" | "paid";
type LangFilter = "all" | "en" | "ar";

export default function BrowseScreen() {
  const params = useLocalSearchParams<{ subject?: string; price?: string; focus?: string }>();
  const { t, language, isRTL } = useSettings();
  const theme = useAppTheme();
  const router = useRouter();
  const { books } = useLibrary();
  const { pulling, pull } = usePullToRefresh();
  const grid = useGrid();
  const input = useRef<TextInput>(null);
  const [query, setQuery] = useState("");
  const [price, setPrice] = useState<PriceFilter>("all");
  const [lang, setLang] = useState<LangFilter>("all");
  const [subject, setSubject] = useState("all");
  const [sort, setSort] = useState<SortKey>("default");
  const [sheet, setSheet] = useState<null | "filters" | "authors">(null);

  // Arriving from a "See all" on Home, or from its search button.
  useEffect(() => {
    if (!params.subject && !params.price) return;
    setSubject(params.subject ?? "all");
    setPrice(params.price === "free" || params.price === "paid" ? params.price : "all");
    setLang("all");
    setQuery("");
    router.setParams({ subject: undefined, price: undefined });
  }, [params.subject, params.price, router]);
  useEffect(() => {
    if (!params.focus) return;
    const timer = setTimeout(() => input.current?.focus(), 250);
    return () => clearTimeout(timer);
  }, [params.focus]);

  const subjects = Object.keys(SUBJECT_LABELS).filter((s) => books.some((b) => b.subjects.includes(s)));
  const authors = useMemo(() => listAuthors(books), [books]);

  const filtered = useMemo(() => {
    const list = books.filter((book) => {
      if (price !== "all" && book.paid !== (price === "paid")) return false;
      if (lang !== "all" && !book.editions.includes(lang)) return false;
      if (subject !== "all" && !book.subjects.includes(subject)) return false;
      const labels = book.subjects.flatMap((s) => (SUBJECT_LABELS[s] ? [SUBJECT_LABELS[s].en, SUBJECT_LABELS[s].ar] : []));
      return matchesQuery([book.title, book.titleAr, book.subtitle, book.author, book.authorAr, book.summary, ...labels].filter(Boolean).join(" "), query);
    });
    return sortBooks(list, sort);
  }, [books, price, lang, subject, query, sort]);

  const activeFilters = Number(price !== "all") + Number(lang !== "all") + Number(sort !== "default");
  const reset = () => {
    setQuery("");
    setPrice("all");
    setLang("all");
    setSubject("all");
    setSort("default");
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScreenHeader title={t("tabBrowse")} right={<IconButton icon="people-outline" label={t("authors")} onPress={() => setSheet("authors")} color={theme.accent} />} />
      <SearchField ref={input} value={query} onChangeText={setQuery} onClear={() => setQuery("")} />
      <View style={{ marginTop: 6 }}>
        <ChipRow
          value={subject}
          onChange={setSubject}
          options={[{ value: "all", label: t("subjectAll") }, ...subjects.map((s) => ({ value: s, label: SUBJECT_LABELS[s][language] }))]}
        />
      </View>
      <FlatList
        // FlatList cannot change its column count in place; a new key rebuilds it when a foldable opens.
        key={grid.columns}
        data={filtered}
        keyExtractor={(b) => b.id}
        numColumns={grid.columns}
        columnWrapperStyle={{ gap: grid.gap, flexDirection: rowDir(isRTL) }}
        contentContainerStyle={styles.grid}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshing={pulling}
        onRefresh={pull}
        ListHeaderComponent={
          <View style={{ marginHorizontal: -GUTTER }}>
            <StaleNotice />
            <View style={[styles.bar, { flexDirection: rowDir(isRTL) }]}>
              <Text style={[type.caption, { color: theme.muted }]} accessibilityLiveRegion="polite">
                {t(filtered.length === 1 ? "bookCountOne" : "bookCount", { n: filtered.length })}
              </Text>
              <Pressable onPress={() => setSheet("filters")} accessibilityRole="button" style={[styles.filter, { flexDirection: rowDir(isRTL) }]}>
                <Ionicons name="options-outline" size={18} color={theme.accent} />
                <Text style={[type.label, { color: theme.accent }]}>
                  {t("filterSort")}
                  {activeFilters ? ` (${activeFilters})` : ""}
                </Text>
              </Pressable>
            </View>
          </View>
        }
        ListEmptyComponent={<EmptyState icon="search-outline" title={t("noResults")} body={t("noResultsBody")} action={t("clearFilters")} onAction={reset} />}
        renderItem={({ item }) => <BookTile book={item} width={grid.itemWidth} />}
      />

      <Sheet visible={sheet === "filters"} onClose={() => setSheet(null)} title={t("filterSort")} footer={<Button label={t("showBooks", { n: filtered.length })} onPress={() => setSheet(null)} />}>
        <FilterLabel text={t("price")} />
        <Segmented value={price} onChange={setPrice} options={[{ value: "all", label: t("filterAll") }, { value: "free", label: t("filterFree") }, { value: "paid", label: t("filterPaid") }]} />
        <FilterLabel text={t("bookLanguage")} />
        <Segmented value={lang} onChange={setLang} options={[{ value: "all", label: t("filterAll") }, { value: "en", label: t("langEnglish") }, { value: "ar", label: t("langArabic") }]} />
        <FilterLabel text={t("sortBy")} />
        <Segmented value={sort} onChange={setSort} options={[{ value: "default", label: t("sortDefault") }, { value: "title", label: t("sortTitle") }, { value: "author", label: t("sortAuthor") }]} />
      </Sheet>

      <Sheet visible={sheet === "authors"} onClose={() => setSheet(null)} title={t("authors")}>
        {authors.map(({ author, count }) => (
          <ListRow
            key={author.id}
            label={language === "ar" ? author.nameAr : author.name}
            value={String(count)}
            chevron
            onPress={() => {
              setSheet(null);
              router.push({ pathname: "/author/[id]", params: { id: author.id } });
            }}
          />
        ))}
      </Sheet>
    </View>
  );
}

function FilterLabel({ text }: { text: string }) {
  const theme = useAppTheme();
  const { isRTL } = useSettings();
  return <Text style={[type.label, { color: theme.text, marginTop: 16, marginBottom: 8, textAlign: isRTL ? "right" : "left" }]}>{text}</Text>;
}

const styles = StyleSheet.create({
  grid: { paddingHorizontal: GUTTER, paddingBottom: 40, rowGap: 26 },
  bar: { alignItems: "center", justifyContent: "space-between", paddingHorizontal: GUTTER, marginBottom: -14 },
  filter: { alignItems: "center", gap: 6, minHeight: 48 },
});
