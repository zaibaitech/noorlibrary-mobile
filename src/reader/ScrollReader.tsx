import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View, type ViewToken } from "react-native";
import type { ReaderRow } from "../lib/readerModel";
import { ChapterHeading, PassageContent } from "./Passage";
import { MARGIN, MAX_COLUMN, type ReaderHandle, type ReaderViewProps } from "./types";

/** The whole book as one column. */
export const ScrollReader = forwardRef<ReaderHandle, ReaderViewProps>(function ScrollReader(props, ref) {
  const { content, chapters, settings, palette, arabicUi, start, highlights, bookmarks, flash, insets, end, onPosition, onTap, onPassage } = props;
  const list = useRef<FlatList<ReaderRow>>(null);
  const rows = useMemo(() => chapters.flat(), [chapters]);
  const chapterIndex = useMemo(() => new Map(content.chapters.map((c, i) => [c.id, i])), [content]);
  const attempts = useRef(0);

  const indexOf = useCallback(
    (chapter: number, unitId?: string) => {
      const inChapter = unitId ? Math.max(0, chapters[chapter]?.findIndex((r) => r.kind === "passage" && r.passage.id === unitId) ?? 0) : 0;
      return chapters.slice(0, chapter).reduce((n, c) => n + c.length, 0) + inChapter;
    },
    [chapters],
  );
  const first = useRef(indexOf(start.chapterIndex, start.unitId)).current;
  // Hidden until the saved place is reached, so opening a book does not flash its first page.
  const [settled, setSettled] = useState(first === 0);

  const scrollTo = useCallback((index: number) => list.current?.scrollToIndex({ index, animated: false, viewPosition: 0, viewOffset: 60 }), []);
  useImperativeHandle(
    ref,
    () => ({
      goTo: (chapter, unitId) => {
        attempts.current = 0;
        scrollTo(indexOf(chapter, unitId));
      },
    }),
    [indexOf, scrollTo],
  );
  useEffect(() => {
    if (!first) return;
    const jump = setTimeout(() => scrollTo(first), 50);
    const show = setTimeout(() => setSettled(true), 700);
    return () => {
      clearTimeout(jump);
      clearTimeout(show);
    };
  }, [first, scrollTo]);

  const report = useRef(onPosition);
  report.current = onPosition;
  const ready = useRef(settled);
  ready.current = settled;
  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken<ReaderRow>[] }) => {
    if (!ready.current) return;
    const seen = viewableItems.map((v) => v.item);
    const passages = seen.filter((r) => r.kind === "passage");
    const top = passages[0];
    if (top) {
      report.current({ chapterIndex: chapterIndex.get(top.chapter.id) ?? 0, unitId: top.passage.id, unitIndex: top.unitIndex, endUnitIndex: passages[passages.length - 1].unitIndex });
    }
  }).current;

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        ref={list}
        data={rows}
        keyExtractor={(row) => row.key}
        style={{ opacity: settled ? 1 : 0 }}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 64, paddingBottom: insets.bottom + 90 }]}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 10 }}
        onScrollToIndexFailed={({ index, averageItemLength }) => {
          // Rows have no known height until drawn: jump near the target, let it draw, and try again.
          if (attempts.current++ > 8) return;
          list.current?.scrollToOffset({ offset: Math.max(0, index * (averageItemLength || 120)), animated: false });
          setTimeout(() => scrollTo(index), 80);
        }}
        initialNumToRender={12}
        windowSize={9}
        ListFooterComponent={<View style={{ paddingVertical: 30 }}>{end}</View>}
        renderItem={({ item }) =>
          item.kind === "chapter" ? (
            <Pressable onPress={onTap} accessible={false}>
              <ChapterHeading row={item} content={content} settings={settings} palette={palette} arabicUi={arabicUi} divider />
            </Pressable>
          ) : (
            <Pressable onPress={onTap} onLongPress={() => onPassage({ passage: item.passage, chapterId: item.chapter.id })} delayLongPress={350}>
              <PassageContent
                row={item}
                language={content.language}
                settings={settings}
                palette={palette}
                highlight={highlights.get(item.passage.id)}
                bookmarked={bookmarks.has(item.passage.id)}
                flash={flash === item.passage.id}
              />
            </Pressable>
          )
        }
      />
      {settled ? null : <ActivityIndicator style={StyleSheet.absoluteFill} color={palette.accent} />}
    </View>
  );
});

const styles = StyleSheet.create({
  content: { paddingHorizontal: MARGIN, width: "100%", maxWidth: MAX_COLUMN + MARGIN * 2, alignSelf: "center" },
});
