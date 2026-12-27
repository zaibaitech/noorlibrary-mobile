import React, { useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { BookCover } from "../../src/components/BookCover";
import { displayAuthor, displayTitle, useOpenBook } from "../../src/components/BookCard";
import { ChipRow } from "../../src/components/Chips";
import { StaleNotice } from "../../src/components/StaleNotice";
import { EmptyState, IconButton, ListRow, ProgressBar, ScreenHeader, Sheet } from "../../src/components/ui";
import { usePullToRefresh } from "../../src/hooks/usePullToRefresh";
import { useReading } from "../../src/hooks/useReading";
import { buildShelf, filterShelf, type ShelfBook, type ShelfFilter } from "../../src/lib/shelf";
import { useAuth, useSettings } from "../../src/state/AppProviders";
import { useLibrary } from "../../src/state/LibraryProvider";
import { formatBytes } from "../../src/storage/downloads";
import { removeOpenedBook } from "../../src/storage/localStore";
import { GUTTER, radius, rowDir, useGrid } from "../../src/theme/layout";
import { textStyle, type } from "../../src/theme/type";
import { useAppTheme } from "../../src/theme/useAppTheme";

export default function MyBooksScreen() {
  const { t, isRTL } = useSettings();
  const theme = useAppTheme();
  const router = useRouter();
  const { account, configured } = useAuth();
  const { books, entries, savedIds, saved } = useLibrary();
  const { opened, progress, loaded, reload } = useReading();
  const { pulling, pull } = usePullToRefresh();
  const grid = useGrid();
  const [filter, setFilter] = useState<ShelfFilter>("all");
  const [menuId, setMenuId] = useState<string | null>(null);

  const shelf = useMemo(() => buildShelf({ books, entries, opened, progress, savedIds }), [books, entries, opened, progress, savedIds]);
  const items = filterShelf(shelf, filter);
  const menu = shelf.find((s) => s.book.id === menuId) ?? null;
  const usedBytes = saved.reduce((sum, b) => sum + b.bytes, 0);

  const empty = {
    all: { icon: "book-outline", title: t("myBooksEmpty"), body: t("myBooksEmptyBody") },
    downloaded: { icon: "arrow-down-circle-outline", title: t("downloadedEmpty"), body: t("downloadedEmptyBody") },
    reading: { icon: "bookmark-outline", title: t("readingEmpty"), body: t("myBooksEmptyBody") },
    finished: { icon: "checkmark-circle-outline", title: t("finishedEmpty"), body: t("finishedEmptyBody") },
  } as const;

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScreenHeader title={t("tabMyBooks")} />
      <ChipRow
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: t("filterAll") },
          { value: "downloaded", label: t("downloaded") },
          { value: "reading", label: t("inProgress") },
          { value: "finished", label: t("finished") },
        ]}
      />
      <FlatList
        key={grid.columns}
        data={items}
        keyExtractor={(item) => item.book.id}
        numColumns={grid.columns}
        columnWrapperStyle={{ gap: grid.gap, flexDirection: rowDir(isRTL) }}
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: 8, paddingBottom: 40, rowGap: 18 }}
        refreshing={pulling}
        onRefresh={pull}
        ListHeaderComponent={
          <View style={{ marginHorizontal: -GUTTER, marginBottom: 6 }}>
            <StaleNotice />
            {!account && configured ? (
              <Pressable
                onPress={() => router.push("/account")}
                accessibilityRole="button"
                style={[styles.signIn, { backgroundColor: theme.surface, borderColor: theme.line, flexDirection: rowDir(isRTL) }]}
              >
                <Ionicons name="person-circle-outline" size={28} color={theme.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={[type.label, { color: theme.accent, textAlign: isRTL ? "right" : "left" }]}>{t("signInOrCreate")}</Text>
                  <Text style={[type.caption, { color: theme.muted, marginTop: 2, textAlign: isRTL ? "right" : "left" }]}>{t("myBooksSignIn")}</Text>
                </View>
                <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={18} color={theme.muted} />
              </Pressable>
            ) : null}
            {filter === "downloaded" && usedBytes ? (
              <Text style={[type.caption, { color: theme.muted, marginHorizontal: GUTTER, marginTop: 6, textAlign: isRTL ? "right" : "left" }]}>{t("storageUsed", { size: formatBytes(usedBytes) })}</Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={loaded ? <EmptyState {...empty[filter]} action={filter === "all" ? t("browseBooks") : undefined} onAction={() => router.push("/browse")} /> : null}
        renderItem={({ item }) => <ShelfItem item={item} width={grid.itemWidth} edition={progress[item.book.id]?.edition} onMenu={() => setMenuId(item.book.id)} />}
      />
      <BookMenu item={menu} onClose={() => setMenuId(null)} onChanged={reload} />
    </View>
  );
}

function ShelfItem({ item, width, edition, onMenu }: { item: ShelfBook; width: number; edition?: string; onMenu: () => void }) {
  const { t, language, isRTL } = useSettings();
  const theme = useAppTheme();
  const router = useRouter();
  const { downloading } = useLibrary();
  const { book } = item;
  const title = displayTitle(book, language === "ar");
  const author = displayAuthor(book, language === "ar");
  const status = item.finished ? t("finished") : item.percent !== undefined ? `${Math.round(item.percent)}%` : t("notStarted");
  return (
    <View style={{ width }}>
      <Pressable
        onPress={() => router.push({ pathname: "/reader/[id]", params: { id: book.id, ...(edition ? { edition } : {}) } })}
        onLongPress={onMenu}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${author}, ${status}${item.saved ? ", " + t("onDevice") : ""}`}
        style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
      >
        <BookCover book={book} width={width} preferArabic={language === "ar"} />
        <View style={{ marginTop: 12 }}>
          <ProgressBar percent={item.percent ?? 0} />
        </View>
      </Pressable>
      <View style={[styles.itemFoot, { flexDirection: rowDir(isRTL) }]}>
        <View style={{ flex: 1, paddingTop: 8 }}>
          <Text style={[textStyle("bookTitle", title, undefined, isRTL), { color: theme.text }]} numberOfLines={2}>
            {title}
          </Text>
          <View style={[styles.status, { flexDirection: rowDir(isRTL) }]}>
            <Text style={[type.caption, { color: theme.muted }]}>{status}</Text>
            {downloading.has(book.id) ? (
              <ActivityIndicator size="small" color={theme.accent} />
            ) : (
              <Ionicons name={item.saved ? "arrow-down-circle" : "cloud-outline"} size={16} color={item.saved ? theme.accent : theme.muted} />
            )}
          </View>
        </View>
        <IconButton icon="ellipsis-vertical" size={18} color={theme.muted} label={`${t("moreOptions")}: ${title}`} onPress={onMenu} style={isRTL ? { marginLeft: -14 } : { marginRight: -14 }} />
      </View>
    </View>
  );
}

function BookMenu({ item, onClose, onChanged }: { item: ShelfBook | null; onClose: () => void; onChanged: () => void }) {
  const { t, language } = useSettings();
  const theme = useAppTheme();
  const open = useOpenBook();
  const { download, remove, downloading, saved } = useLibrary();
  const [failed, setFailed] = useState(false);
  if (!item) return null;
  const { book } = item;
  const bytes = saved.filter((b) => b.bookId === book.id).reduce((sum, b) => sum + b.bytes, 0);
  const close = () => {
    setFailed(false);
    onClose();
  };
  return (
    <Sheet visible onClose={close} title={displayTitle(book, language === "ar")}>
      {item.saved ? (
        <ListRow
          icon="trash-outline"
          label={t("removeDownload")}
          detail={formatBytes(bytes)}
          onPress={() => {
            void remove(book.id);
            close();
          }}
        />
      ) : item.owned || !book.paid ? (
        <ListRow
          icon="arrow-down-circle-outline"
          label={downloading.has(book.id) ? t("downloadingBook") : t("download")}
          detail={t("downloadHelp")}
          onPress={
            downloading.has(book.id)
              ? undefined
              : async () => {
                  setFailed(false);
                  if (await download(book)) close();
                  else setFailed(true);
                }
          }
        />
      ) : null}
      {failed ? <Text style={[type.caption, { color: theme.danger, marginBottom: 6 }]}>{t("downloadFailed")}</Text> : null}
      <ListRow
        icon="information-circle-outline"
        label={t("bookDetails")}
        onPress={() => {
          close();
          open(book.id);
        }}
      />
      {!item.owned ? (
        <ListRow
          icon="close-circle-outline"
          label={t("removeFromShelf")}
          detail={t("removeFromShelfHelp")}
          onPress={async () => {
            close();
            await remove(book.id);
            await removeOpenedBook(book.id);
            onChanged();
          }}
        />
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  signIn: { marginHorizontal: GUTTER, marginTop: 10, paddingHorizontal: 14, minHeight: 60, paddingVertical: 8, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, alignItems: "center", gap: 12 },
  itemFoot: { alignItems: "flex-start" },
  status: { alignItems: "center", gap: 6, marginTop: 4 },
});
