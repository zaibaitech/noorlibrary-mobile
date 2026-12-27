import React from "react";
import { FlatList, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { BookTile } from "../../src/components/BookCard";
import { BackBar } from "../../src/components/ui";
import { resolveAuthor, sortBooks } from "../../src/lib/curation";
import { useSettings } from "../../src/state/AppProviders";
import { useLibrary } from "../../src/state/LibraryProvider";
import { GUTTER, rowDir, useGrid } from "../../src/theme/layout";
import { textStyle, type } from "../../src/theme/type";
import { useAppTheme } from "../../src/theme/useAppTheme";

export default function AuthorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, language, isRTL } = useSettings();
  const theme = useAppTheme();
  const { books } = useLibrary();
  const grid = useGrid();
  const list = sortBooks(books.filter((b) => b.authorId === id), "title");
  const author = list[0] ? resolveAuthor(list[0].author, list[0].authorAr) : null;
  const name = author ? (language === "ar" ? author.nameAr : author.name) : "";
  const other = author ? (language === "ar" ? author.name : author.nameAr) : "";

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <BackBar />
      <FlatList
        key={grid.columns}
        data={list}
        keyExtractor={(b) => b.id}
        numColumns={grid.columns}
        columnWrapperStyle={{ gap: grid.gap, flexDirection: rowDir(isRTL) }}
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: 40, rowGap: 26 }}
        ListHeaderComponent={
          author ? (
            <View style={{ alignItems: "center", paddingTop: 4, paddingBottom: 4 }}>
              <Text style={[textStyle("display", name, "center"), { color: theme.text }]} accessibilityRole="header">
                {name}
              </Text>
              {other && other !== name ? <Text style={[textStyle("heading", other, "center"), { color: theme.gold, marginTop: 2 }]}>{other}</Text> : null}
              <Text style={[type.caption, { color: theme.muted, marginTop: 6 }]}>{t(list.length === 1 ? "bookCountOne" : "bookCount", { n: list.length })}</Text>
            </View>
          ) : null
        }
        ListEmptyComponent={<Text style={[type.body, { color: theme.muted, textAlign: "center", marginTop: 60 }]}>{t("notFound")}</Text>}
        renderItem={({ item }) => <BookTile book={item} width={grid.itemWidth} />}
      />
    </View>
  );
}
