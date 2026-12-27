import React, { useMemo, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, TextInput, View } from "react-native";
import { useCatalog, useMyLibrary } from "../../src/hooks/useCatalog";
import { BookGridItem, gridMetrics, useGridColumnWidth } from "../../src/components/BookCard";
import { ChipRow } from "../../src/components/Chips";
import { Notice } from "../../src/components/Section";
import { useSettings } from "../../src/state/AppProviders";
import { useAppTheme } from "../../src/theme/useAppTheme";
import { SUBJECT_LABELS } from "../../src/i18n/strings";
import { matchesQuery } from "../../src/lib/search";

type PriceFilter = "all" | "free" | "paid";
type LangFilter = "all" | "en" | "ar";

export default function LibraryScreen() {
  const { t, language, isRTL } = useSettings();
  const theme = useAppTheme();
  const { books, source, loading, reload } = useCatalog();
  const { entries } = useMyLibrary();
  const [query, setQuery] = useState("");
  const [price, setPrice] = useState<PriceFilter>("all");
  const [lang, setLang] = useState<LangFilter>("all");
  const [subject, setSubject] = useState<string>("all");
  const ownedIds = new Set(entries.map((e) => e.bookId));
  const columnWidth = useGridColumnWidth();

  const subjects = Object.keys(SUBJECT_LABELS).filter((s) => books.some((b) => b.subjects.includes(s)));

  const filtered = useMemo(
    () =>
      books.filter((book) => {
        if (price === "free" && book.paid) return false;
        if (price === "paid" && !book.paid) return false;
        if (lang !== "all" && !book.editions.includes(lang)) return false;
        if (subject !== "all" && !book.subjects.includes(subject)) return false;
        const haystack = [book.title, book.titleAr ?? "", book.subtitle ?? "", book.author, book.authorAr ?? "", book.summary ?? ""].join(" ");
        return matchesQuery(haystack, query);
      }),
    [books, price, lang, subject, query],
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t("searchPlaceholder")}
        placeholderTextColor={theme.muted}
        autoCorrect={false}
        clearButtonMode="while-editing"
        style={[styles.search, { backgroundColor: theme.surface, borderColor: theme.line, color: theme.text, textAlign: isRTL ? "right" : "left" }]}
        accessibilityLabel={t("search")}
      />
      <ChipRow
        value={price}
        onChange={setPrice}
        options={[
          { value: "all", label: t("filterAll") },
          { value: "free", label: t("filterFree") },
          { value: "paid", label: t("filterPaid") },
        ]}
      />
      <ChipRow
        value={lang}
        onChange={setLang}
        options={[
          { value: "all", label: t("langAll") },
          { value: "en", label: t("langEnglish") },
          { value: "ar", label: t("langArabic") },
        ]}
      />
      <ChipRow
        value={subject}
        onChange={setSubject}
        options={[{ value: "all", label: t("subjectAll") }, ...subjects.map((s) => ({ value: s, label: SUBJECT_LABELS[s][language] }))]}
      />
      {source === "fallback" ? <Notice text={t("offlineNotice")} /> : null}
      <FlatList
        data={filtered}
        keyExtractor={(b) => b.id}
        numColumns={2}
        columnWrapperStyle={[styles.gridRow, isRTL && { flexDirection: "row-reverse" }]}
        contentContainerStyle={styles.grid}
        refreshing={loading}
        onRefresh={reload}
        ListEmptyComponent={
          loading ? <ActivityIndicator style={{ marginTop: 30 }} color={theme.accent} /> : <Text style={[styles.empty, { color: theme.muted }]}>{t("noResults")}</Text>
        }
        renderItem={({ item }) => <BookGridItem book={item} owned={ownedIds.has(item.id) || item.owned} width={columnWidth} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  search: { marginHorizontal: 16, marginTop: 12, marginBottom: 4, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  grid: { paddingHorizontal: gridMetrics.padding, paddingTop: 10, paddingBottom: 32 },
  gridRow: { gap: gridMetrics.gap, marginBottom: gridMetrics.gap, alignItems: "stretch" },
  empty: { textAlign: "center", marginTop: 40, fontSize: 15 },
});
