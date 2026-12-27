import React, { useCallback, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useCatalog, useMyLibrary } from "../../src/hooks/useCatalog";
import { getAllProgress, getDownloadedBookIds, getOpenedBooks, type OpenedBook, type ReadingProgress } from "../../src/storage/localStore";
import { MyBookCard } from "../../src/components/BookCard";
import { ChipRow } from "../../src/components/Chips";
import { Notice } from "../../src/components/Section";
import { useSettings } from "../../src/state/AppProviders";
import { useAppTheme } from "../../src/theme/useAppTheme";
import type { CatalogBook } from "../../src/api/types";

type Filter = "all" | "owned" | "opened" | "downloaded";

export default function MyBooksScreen() {
  const { t, isRTL } = useSettings();
  const theme = useAppTheme();
  const { books } = useCatalog();
  const { entries, error, signedIn, reload } = useMyLibrary();
  const [opened, setOpened] = useState<OpenedBook[]>([]);
  const [progress, setProgress] = useState<Record<string, ReadingProgress>>({});
  const [downloaded, setDownloaded] = useState<string[]>([]);
  const [filter, setFilter] = useState<Filter>("all");

  useFocusEffect(
    useCallback(() => {
      void getOpenedBooks().then(setOpened);
      void getAllProgress().then(setProgress);
      void getDownloadedBookIds().then(setDownloaded);
      void reload();
    }, [reload]),
  );

  const byId = new Map(books.map((b) => [b.id, b]));
  const placeholder = (id: string, title?: string, titleAr?: string, author?: string, coverUrl?: string): CatalogBook => ({
    id,
    title: title ?? id,
    titleAr,
    author: author ?? "",
    coverUrl,
    languages: [],
    editions: ["en"],
    subjects: [],
    paid: true,
    readable: true,
  });

  const owned: CatalogBook[] = entries.map((e) => byId.get(e.bookId) ?? placeholder(e.bookId, e.title, e.titleAr, e.author, e.coverUrl));
  const ownedIds = new Set(owned.map((b) => b.id));
  const openedBooks: CatalogBook[] = opened
    .filter((o) => !ownedIds.has(o.bookId))
    .map((o) => byId.get(o.bookId) ?? { ...placeholder(o.bookId, o.title, o.titleAr, o.author, o.coverUrl), paid: o.paid });
  const downloadedBooks = [...owned, ...openedBooks].filter((b) => downloaded.includes(b.id));

  type Item = { book: CatalogBook; owned: boolean };
  let items: Item[] = [];
  if (filter === "owned") items = owned.map((book) => ({ book, owned: true }));
  else if (filter === "opened") items = openedBooks.map((book) => ({ book, owned: false }));
  else if (filter === "downloaded") items = downloadedBooks.map((book) => ({ book, owned: ownedIds.has(book.id) }));
  else items = [...owned.map((book) => ({ book, owned: true })), ...openedBooks.map((book) => ({ book, owned: false }))];

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ paddingTop: 6 }}>
        <ChipRow
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: t("filterAll") },
            { value: "owned", label: t("myBooksOwned") },
            { value: "opened", label: t("myBooksOpened") },
            { value: "downloaded", label: t("downloaded") },
          ]}
        />
      </View>
      {!signedIn ? <Notice text={t("myBooksEmptySignedOut")} /> : null}
      {signedIn && error ? <Notice text={t("offlineNotice")} /> : null}
      {filter === "downloaded" ? <Notice text={t("downloadedStub")} /> : null}
      <FlatList
        data={items}
        keyExtractor={(item) => item.book.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 32 }}
        ListEmptyComponent={
          filter === "downloaded" ? null : <Text style={[styles.empty, { color: theme.muted }, isRTL && styles.rtl]}>{t("myBooksEmpty")}</Text>
        }
        renderItem={({ item }) => <MyBookCard book={item.book} owned={item.owned} percent={progress[item.book.id]?.percent ?? 0} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { textAlign: "center", marginTop: 40, fontSize: 15, paddingHorizontal: 20 },
  rtl: { writingDirection: "rtl" },
});
