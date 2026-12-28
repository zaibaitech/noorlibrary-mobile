import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, Easing, PanResponder, PixelRatio, Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { edgeIsClear, pageForAnchor, paginate, textAreaHeight, type Page, type RowMeasure, type Slice } from "../lib/paginate";
import { chapterTitle } from "../lib/readerModel";
import { swipeStep, tapStep } from "../lib/turning";
import { passageMinutes } from "../lib/readingTime";
import { useSettings } from "../state/AppProviders";
import { rowDir } from "../theme/layout";
import { bodyStyle } from "./bodyStyle";
import { ChapterHeading, PassageContent } from "./Passage";
import { MARGIN, MAX_COLUMN, turnsRtl, type ReaderHandle, type ReaderViewProps } from "./types";

/** A point in the text. Kept as passage + fraction, so it survives any change of text size or screen. */
type Anchor = { row: number; fraction: number } | "first" | "last";
type Place = { chapter: number; anchor: Anchor };

// Whole pixels throughout, or a page would start between two pixels and show a sliver of the next line.
const pixels = PixelRatio.roundToNearestPixel;
const HEADER = pixels(34);
const FOOTER = pixels(34);
/** Least space between the last line and the footer. */
const BREATHING = pixels(18);
/** How far a page shows beyond its own lines; less than the space above the footer. */
const SLACK = pixels(14);
/** Passages measured per step; small enough to keep page turns smooth while a long chapter is still measuring. */
const BATCH = 16;

export const PagedReader = forwardRef<ReaderHandle, ReaderViewProps>(function PagedReader(props, ref) {
  const { chapters, start, settings, content, insets } = props;
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const place = useRef<Place | null>(null);
  const inner = useRef<{ go: (place: Place) => void }>(null);

  const placeOf = useCallback(
    (chapter: number, unitId?: string, fraction = 0): Place => {
      const row = unitId ? chapters[chapter]?.findIndex((r) => r.kind === "passage" && r.passage.id === unitId) ?? -1 : -1;
      return { chapter, anchor: row > 0 ? { row, fraction } : "first" };
    },
    [chapters],
  );
  if (!place.current) place.current = placeOf(start.chapterIndex, start.unitId, start.fraction);
  useImperativeHandle(ref, () => ({ goTo: (chapter, unitId) => inner.current?.go(placeOf(chapter, unitId)) }), [placeOf]);

  // Anything that moves a line break starts a fresh set of pages, at the same place in the text.
  const { arabicSize, translationSize, lineSpacing, alignment, mode, vowels } = settings;
  const layoutKey = [size?.width, size?.height, insets.top, insets.bottom, arabicSize, translationSize, lineSpacing, alignment, mode, vowels, content.edition].join("|");

  return (
    <View
      style={{ flex: 1, overflow: "hidden" }}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((s) => (s && s.width === width && s.height === height ? s : { width, height }));
      }}
    >
      {size ? <Pages key={layoutKey} ref={inner} {...props} size={size} place={place} /> : null}
    </View>
  );
});

type PagesProps = ReaderViewProps & { size: { width: number; height: number }; place: React.RefObject<Place | null> };
type Spot = { chapter: number; page: number };

const Pages = forwardRef<{ go: (place: Place) => void }, PagesProps>(function Pages(props, ref) {
  const { content, chapters, settings, palette, arabicUi, size, insets, onPosition, onTap, badge, place: saved } = props;
  const { t, isRTL } = useSettings();
  const rtl = turnsRtl(content.language);
  const direction = rtl ? -1 : 1;
  // Whole pixels: Android rounds the width when it measures text and again, differently, when it draws it.
  const column = Math.floor(Math.min(MAX_COLUMN, size.width - MARGIN * 2) * PixelRatio.get()) / PixelRatio.get();
  const top = pixels(insets.top);
  const available = size.height - top - insets.bottom - HEADER - FOOTER - BREATHING;
  const pageHeight = useMemo(() => {
    return textAreaHeight(available, bodyStyle(settings, content.language === "ar" && settings.mode !== "english").lineHeight);
  }, [available, content.language, settings]);

  const [place, setPlace] = useState<Place>(saved.current!);
  const [slot, setSlot] = useState(0);
  const [measured, setMeasured] = useState<Record<number, RowMeasure[]>>({});
  const x = useRef(new Animated.Value(0)).current;

  // A passage on screen that is not as tall as it was when measured (a font that arrived late, say) would be cut
  // in the wrong places. Throw the measurements away and break the pages again.
  const [round, setRound] = useState(0);
  const retries = useRef(0);
  const verify = (chapter: number, row: number) => (now: RowMeasure) => {
    const then = measured[chapter]?.[row];
    if (!then || Math.abs(then.height - now.height) <= 0.75 || retries.current >= 3) return;
    retries.current++;
    setPlace(saved.current!);
    cache.current.clear();
    setMeasured({});
    setRound(retries.current);
  };

  /* ---- pages of a chapter, as far as it has been measured */
  const cache = useRef(new Map<number, { count: number; pages: Page[]; complete: boolean }>());
  const pagesOf = useCallback(
    (chapter: number) => {
      const rows = measured[chapter] ?? [];
      const hit = cache.current.get(chapter);
      if (hit && hit.count === rows.length) return hit;
      const complete = rows.length === chapters[chapter]?.length;
      const all = paginate(rows, pageHeight);
      // The last page of a half-measured chapter may still grow.
      const entry = { count: rows.length, pages: complete ? all : all.slice(0, -1), complete };
      cache.current.set(chapter, entry);
      return entry;
    },
    [measured, chapters, pageHeight],
  );

  const spot = useMemo<Spot | null>(() => {
    if (place.chapter >= chapters.length) return { chapter: chapters.length, page: 0 };
    const { pages, complete } = pagesOf(place.chapter);
    if (place.anchor === "first") return pages.length ? { chapter: place.chapter, page: 0 } : null;
    if (place.anchor === "last") return complete ? { chapter: place.chapter, page: pages.length - 1 } : null;
    const page = pageForAnchor(pages, measured[place.chapter] ?? [], place.anchor.row, place.anchor.fraction);
    const lastRow = pages[pages.length - 1]?.at(-1)?.row ?? -1;
    return page >= 0 && (complete || lastRow > place.anchor.row) ? { chapter: place.chapter, page } : null;
  }, [place, pagesOf, chapters.length, measured]);

  /** The page before or after a page; "wait" while it is still being measured. */
  const neighbour = (from: Spot, step: 1 | -1): Spot | null | "wait" => {
    if (step === 1) {
      if (from.chapter >= chapters.length) return null;
      const { pages, complete } = pagesOf(from.chapter);
      if (from.page + 1 < pages.length) return { chapter: from.chapter, page: from.page + 1 };
      if (!complete) return "wait";
      if (from.chapter + 1 === chapters.length) return { chapter: chapters.length, page: 0 };
      return pagesOf(from.chapter + 1).pages.length ? { chapter: from.chapter + 1, page: 0 } : "wait";
    }
    if (from.page > 0) return { chapter: from.chapter, page: from.page - 1 };
    if (from.chapter === 0) return null;
    const { pages, complete } = pagesOf(from.chapter - 1);
    return complete ? { chapter: from.chapter - 1, page: pages.length - 1 } : "wait";
  };
  const next = spot && neighbour(spot, 1);
  const previous = spot && neighbour(spot, -1);

  const anchorOf = (s: Spot): Place => {
    const first = pagesOf(s.chapter).pages[s.page]?.[0];
    if (!first) return { chapter: s.chapter, anchor: "first" };
    const height = measured[s.chapter][first.row].height || 1;
    return { chapter: s.chapter, anchor: { row: first.row, fraction: first.from / height } };
  };

  /* ---- turning */
  // Pages sit side by side at slot * width and the whole strip moves, so the next page is already drawn when the
  // finger starts to move and nothing has to be reset afterwards.
  const settle = (to: number) => Animated.timing(x, { toValue: -to * size.width * direction, duration: 230, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  const turn = (step: 1 | -1) => {
    const to = step === 1 ? next : previous;
    if (!to || to === "wait") return settle(slot);
    setPlace(anchorOf(to));
    setSlot(slot + step);
    settle(slot + step);
  };
  const live = useRef({ turn, settle, slot });
  live.current = { turn, settle, slot };

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onPanResponderMove: (_, g) => x.setValue(-live.current.slot * size.width * direction + g.dx),
      onPanResponderRelease: (_, g) => {
        const step = swipeStep(g.dx, g.vx, size.width, rtl);
        if (step) live.current.turn(step);
        else live.current.settle(live.current.slot);
      },
      onPanResponderTerminate: () => live.current.settle(live.current.slot),
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;

  const onPress = (e: GestureResponderEvent) => {
    const step = tapStep(e.nativeEvent.pageX / size.width, rtl);
    if (step) turn(step);
    else onTap();
  };

  useImperativeHandle(ref, () => ({ go: setPlace }), []);

  /* ---- reporting */
  const minutes = useMemo(() => chapters.map(() => null as number[] | null), [chapters]);
  const info = (s: Spot) => {
    const { pages, complete } = pagesOf(s.chapter);
    const page = pages[s.page] ?? [];
    const last = page[page.length - 1];
    const times = (minutes[s.chapter] ??= passageMinutes(content.chapters[s.chapter]));
    // Row 0 is the heading, so passage n is row n + 1.
    const height = last ? measured[s.chapter][last.row].height || 1 : 1;
    const rest = last ? times.slice(last.row).reduce((a, b) => a + b, 0) + (last.row > 0 ? (times[last.row - 1] ?? 0) * (1 - last.to / height) : 0) : 0;
    return { count: complete ? pages.length : null, minutesLeft: rest };
  };

  const spotKey = spot ? `${spot.chapter}:${spot.page}` : null;
  useEffect(() => {
    if (!spot || spot.chapter >= chapters.length) return;
    // Keep the reader's own anchor when only the layout changed: moving it to the top of the page each time would
    // creep backwards through the book with every change of text size.
    saved.current = typeof place.anchor === "object" ? place : anchorOf(spot);
    const page = pagesOf(spot.chapter).pages[spot.page];
    const rows = chapters[spot.chapter];
    const passages = page.map((s) => rows[s.row]).filter((r) => r.kind === "passage");
    const before = chapters.slice(0, spot.chapter).reduce((n, c) => n + c.length - 1, 0);
    const top = page[0];
    onPosition({
      chapterIndex: spot.chapter,
      fraction: top && rows[top.row].kind === "passage" ? top.from / (measured[spot.chapter][top.row].height || 1) : 0,
      unitId: passages[0]?.passage.id ?? (rows[1]?.kind === "passage" ? rows[1].passage.id : null),
      unitIndex: passages[0]?.unitIndex ?? before,
      endUnitIndex: passages[passages.length - 1]?.unitIndex ?? before,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotKey]);

  /* ---- measuring: this chapter first, then whichever neighbour the reader is about to reach */
  const queue = [place.chapter];
  if (spot && spot.chapter < chapters.length) {
    const { pages } = pagesOf(spot.chapter);
    if (spot.page >= pages.length - 2) queue.push(spot.chapter + 1);
    if (spot.page <= 1) queue.push(spot.chapter - 1);
  } else if (spot) queue.push(chapters.length - 1);
  const job = queue.find((c) => c >= 0 && c < chapters.length && (measured[c]?.length ?? 0) < chapters[c].length);

  const renderPage = (s: Spot | null | "wait") => {
    if (!s || s === "wait") {
      return s === "wait" || !spot ? <ActivityIndicator style={{ flex: 1 }} color={palette.accent} /> : null;
    }
    if (s.chapter >= chapters.length) {
      return (
        <ScrollView style={{ alignSelf: "stretch" }} contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }}>
          {props.end}
        </ScrollView>
      );
    }
    const rows = chapters[s.chapter];
    const { count, minutesLeft } = info(s);
    const left = Math.ceil(minutesLeft);
    return (
      <>
        <Text allowFontScaling={false} numberOfLines={1} style={[styles.pageHeader, { color: palette.muted, marginTop: top, width: column }]}>
          {badge ? `${badge} · ` : ""}
          {chapterTitle(content.chapters[s.chapter], content.language, arabicUi)}
        </Text>
        <View style={{ flex: 1, width: column }}>
          {(pagesOf(s.chapter).pages[s.page] ?? []).map((slice) => (
            <PageSlice key={`${slice.row}.${slice.from}`} {...props} rowIndex={slice.row} chapter={s.chapter} rows={rows} slice={slice} measured={measured[s.chapter][slice.row]} onPress={onPress} onMeasure={verify(s.chapter, slice.row)} />
          ))}
        </View>
        <View style={[styles.pageFooter, { width: column, marginBottom: insets.bottom, flexDirection: rowDir(isRTL) }]}>
          <Text allowFontScaling={false} style={[styles.footerText, { color: palette.muted }]}>
            {count ? t("pageOf", { n: s.page + 1, total: count }) : t("page", { n: s.page + 1 })}
          </Text>
          <Text allowFontScaling={false} style={[styles.footerText, { color: palette.muted }]}>
            {left > 0 ? t(left === 1 ? "minutesLeftOne" : "minutesLeft", { n: left }) : t("chapterEnd")}
          </Text>
        </View>
      </>
    );
  };

  return (
    <View style={{ flex: 1 }} {...pan.panHandlers}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: x }] }]}>
        {([-1, 0, 1] as const).map((step) => (
          <Pressable
            key={slot + step}
            onPress={onPress}
            accessible={false}
            accessibilityElementsHidden={step !== 0}
            importantForAccessibility={step === 0 ? "auto" : "no-hide-descendants"}
            style={[styles.page, { width: size.width, left: (slot + step) * size.width * direction, backgroundColor: palette.background }]}
          >
            {renderPage(step === 0 ? spot : step === 1 ? next : previous)}
          </Pressable>
        ))}
      </Animated.View>
      {job !== undefined ? (
        <Measurer
          // A new round must never receive a batch from the one before it.
          key={`${round}:${job}:${measured[job]?.length ?? 0}`}
          {...props}
          rows={chapters[job]}
          from={measured[job]?.length ?? 0}
          width={column}
          onDone={(from, batch) => setMeasured((m) => ((m[job]?.length ?? 0) === from ? { ...m, [job]: [...(m[job] ?? []), ...batch] } : m))}
        />
      ) : null}
    </View>
  );
});

type RowProps = ReaderViewProps & { rows: ReaderViewProps["chapters"][number]; rowIndex: number; chapter: number; slice: Slice; measured: RowMeasure; onPress: (e: GestureResponderEvent) => void; onMeasure: (m: RowMeasure) => void };

/** The part of a passage one page shows. */
function PageSlice(props: RowProps) {
  const { slice, measured } = props;
  const [exact, setExact] = useState(false);
  const [from, to] = [pixels(slice.from), pixels(slice.to)];
  // Lines of other pages are not drawn at all, so the edges can leave room for a line that sits a few pixels off,
  // and for Arabic marks that hang below it. Highlights may reach past the sides.
  const above = !exact && edgeIsClear(measured.segments, slice.from) ? SLACK : 0;
  const below = !exact && edgeIsClear(measured.segments, slice.to) ? SLACK : 0;
  return (
    <View style={{ height: to - from, flexShrink: 0, marginHorizontal: -MARGIN }}>
      <View style={{ position: "absolute", top: -above, bottom: -below, left: 0, right: 0, overflow: "hidden", paddingHorizontal: MARGIN }}>
        <View style={{ marginTop: above - from }}>
          <Row {...props} onMoved={() => setExact(true)} />
        </View>
      </View>
    </View>
  );
}

function Row({ rows, rowIndex, chapter, slice, measured, onPress, onMeasure, onMoved, onPassage, content, settings, palette, arabicUi, highlights, bookmarks, flash }: RowProps & { onMoved: () => void }) {
  const row = rows[rowIndex];
  if (row.kind === "chapter") return <ChapterHeading row={row} content={content} settings={settings} palette={palette} arabicUi={arabicUi} onMeasure={onMeasure} />;
  const id = row.passage.id;
  return (
    <Pressable onPress={onPress} onLongPress={() => onPassage({ passage: row.passage, chapterId: content.chapters[chapter].id })} delayLongPress={350}>
      <PassageContent row={row} language={content.language} settings={settings} palette={palette} highlight={highlights.get(id)} bookmarked={bookmarks.has(id)} flash={flash === id} from={slice.from} to={slice.to} measured={measured} onMoved={onMoved} onMeasure={onMeasure} />
    </Pressable>
  );
}

/** Lays out a batch of rows out of sight and reports their line positions. */
function Measurer({ rows, from, width, onDone, content, settings, palette, arabicUi }: ReaderViewProps & { rows: ReaderViewProps["chapters"][number]; from: number; width: number; onDone: (from: number, batch: RowMeasure[]) => void }) {
  const batch = rows.slice(from, from + BATCH);
  const results = useRef<RowMeasure[]>([]);
  const received = useRef(0);
  const report = (index: number) => (m: RowMeasure) => {
    results.current[index] = m;
    if (++received.current === batch.length) onDone(from, results.current);
  };
  return (
    <View style={[styles.measurer, { width }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {batch.map((row, i) =>
        row.kind === "chapter" ? (
          <ChapterHeading key={row.key} row={row} content={content} settings={settings} palette={palette} arabicUi={arabicUi} onMeasure={report(i)} />
        ) : (
          <PassageContent key={row.key} row={row} language={content.language} settings={settings} palette={palette} onMeasure={report(i)} />
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { position: "absolute", top: 0, bottom: 0, alignItems: "center" },
  pageHeader: { height: HEADER, lineHeight: HEADER - 6, fontSize: 12, textAlign: "center" },
  pageFooter: { height: FOOTER, alignItems: "center", justifyContent: "space-between" },
  footerText: { fontSize: 12, fontVariant: ["tabular-nums"] },
  measurer: { position: "absolute", top: 0, left: MARGIN, opacity: 0 },
});
