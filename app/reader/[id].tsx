import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fetchBook, fetchFullContent, type ContentFailure } from "../../src/api/mobileApi";
import type { BookContent, CatalogBook, Edition } from "../../src/api/types";
import { displayTitle } from "../../src/components/BookCard";
import { Segmented } from "../../src/components/Chips";
import { ReaderSettingsControls } from "../../src/components/ReaderSettingsControls";
import { Button, EmptyState, IconButton, Sheet } from "../../src/components/ui";
import { percentRead } from "../../src/lib/access";
import { MALIKI_PATH } from "../../src/lib/curation";
import { passageUrl } from "../../src/lib/links";
import { buildRows, chapterTitle, countUnits, searchablePassages, type ReaderRow } from "../../src/lib/readerModel";
import { chapterMinutes } from "../../src/lib/readingTime";
import { quoteVersions } from "../../src/lib/sharing";
import { resolvePalette, type ReaderPalette } from "../../src/lib/readerSettings";
import { hasArabic, searchPassages } from "../../src/lib/search";
import { PagedReader } from "../../src/reader/PagedReader";
import { PassageSheet } from "../../src/reader/PassageSheet";
import { SampleEnd, type UnlockResult } from "../../src/reader/SampleEnd";
import { ScrollReader } from "../../src/reader/ScrollReader";
import { Scrubber } from "../../src/reader/Scrubber";
import { HIGHLIGHT_FILL, turnsRtl, type PassageTarget, type ReaderHandle, type ReaderPosition } from "../../src/reader/types";
import { ShareQuote, type Quote } from "../../src/share/ShareCard";
import { useAuth, useSettings } from "../../src/state/AppProviders";
import { useLibrary } from "../../src/state/LibraryProvider";
import { loadSavedBook } from "../../src/storage/downloads";
import {
  getBookmarks,
  getHighlights,
  getProgress,
  onReadingChange,
  markBookOpened,
  removeHighlight,
  saveHighlight,
  saveProgress,
  toggleBookmark,
  type Bookmark,
  type Highlight,
  type ReadingProgress,
} from "../../src/storage/localStore";
import { rowDir, TOUCH } from "../../src/theme/layout";
import { textStyle, type } from "../../src/theme/type";

type Panel = null | "display" | "contents" | "search";
type Tab = "contents" | "bookmarks" | "notes";
type Loaded = { book: CatalogBook; content: BookContent; start: { chapterIndex: number; unitId?: string; fraction?: number }; knownPercent: number; /** Opened at a place that is already saved, or at a shared passage. */ resumed: boolean };

/** After this long a saved copy is checked against the service, in the background. */
const REFRESH_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

const mainText = (p: PassageTarget["passage"]) => p.arabicVowelled ?? p.arabic ?? p.text ?? p.translation ?? "";

export default function ReaderScreen() {
  const params = useLocalSearchParams<{ id: string; edition?: string; passage?: string }>();
  const id = params.id;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, language, isRTL, dark, readerDefaults: settings, setReaderDefaults: setSettings, ready: settingsReady } = useSettings();
  const { account, ready: authReady } = useAuth();
  const { books, keep, remove, refreshLibrary } = useLibrary();
  const arabicUi = language === "ar";

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failure, setFailure] = useState<ContentFailure | "not-found" | null>(null);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [position, setPosition] = useState<ReaderPosition | null>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const [chrome, setChrome] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [tab, setTab] = useState<Tab>("contents");
  const [query, setQuery] = useState("");
  const [passage, setPassage] = useState<PassageTarget | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const view = useRef<ReaderHandle>(null);
  const turn = useRef(0);
  /** The page the book opened at. Looking at it is not reading on, so it is not saved as a new place. */
  const openedAt = useRef<string | null>(null);
  /** A highlight being shared from the notes list. */
  const [quote, setQuote] = useState<Quote | null>(null);
  /** A more recent place that arrived from another device while this book was open. */
  const [newer, setNewer] = useState<ReadingProgress | null>(null);
  const palette = resolvePalette(settings.theme, dark);
  const chromeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(chromeAnim, { toValue: chrome ? 1 : 0, duration: 200, useNativeDriver: true }).start();
  }, [chrome, chromeAnim]);

  /* ---------------------------------------------------------------- loading */

  const load = async (wantedEdition?: Edition, wantedPassage?: string) => {
    const now = ++turn.current;
    const stale = () => now !== turn.current;
    setFailure(null);
    setLoaded(null);
    setPosition(null);
    const place = await getProgress(id);
    const book = books.find((b) => b.id === id) ?? (await fetchBook(id)).book;
    if (stale()) return;
    if (!book) return setFailure("not-found");
    const edition = wantedEdition ?? place?.edition ?? (arabicUi && book.editions.includes("ar") ? "ar" : book.editions[0]);

    // A copy on the device opens at once, online or not.
    const saved = await loadSavedBook(id, edition, account?.id);
    let content = saved?.content ?? null;
    if (saved && Date.now() - Date.parse(saved.savedAt) > REFRESH_AFTER_MS) {
      void fetchFullContent(id, edition).then((fresh) => {
        if (!fresh.ok || fresh.source !== "api") return;
        if (fresh.content.access === "full") void keep(fresh.content, book.paid);
        // The service answered and no longer grants the whole book (a refund, for example).
        else if (book.paid) void remove(id);
      });
    }
    if (!content) {
      const result = await fetchFullContent(id, edition);
      if (stale()) return;
      if (!result.ok) return setFailure(result.reason);
      content = result.content;
      if (result.source === "api" && content.access === "full") void keep(content, book.paid);
    }
    const [marks, notes] = await Promise.all([getBookmarks(id), getHighlights(id)]);
    if (stale()) return;
    if (!content.chapters.length) return setFailure("unavailable");

    const shared = wantedPassage ? content.chapters.findIndex((c) => c.units.some((u) => u.id === wantedPassage)) : -1;
    const resume = shared < 0 && place && place.edition === edition ? place : null;
    const byUnit = resume?.unitId ? content.chapters.findIndex((c) => c.units.some((u) => u.id === resume.unitId)) : -1;
    const byChapter = resume ? content.chapters.findIndex((c) => c.id === resume.chapterId) : -1;
    setBookmarks(marks);
    setHighlights(notes);
    openedAt.current = null;
    setNewer(null);
    const start = shared >= 0 ? { chapterIndex: shared, unitId: wantedPassage } : byUnit >= 0 ? { chapterIndex: byUnit, unitId: resume!.unitId, fraction: resume!.fraction } : { chapterIndex: Math.max(0, byChapter) };
    setLoaded({ book, content, knownPercent: resume?.percent ?? 0, start, resumed: shared >= 0 || !!resume });
    void markBookOpened({ bookId: id, edition, title: book.title, titleAr: book.titleAr, author: book.author, coverUrl: book.coverUrl, paid: book.paid });
  };

  /** The free sample has ended: if the book is on the account by now, go on in the whole book from the same place. */
  const unlock = async (): Promise<UnlockResult> => {
    const now = loaded?.content;
    if (!now) return "unreachable";
    const owned = await refreshLibrary();
    if (typeof owned === "string") return owned;
    if (!owned.has(id)) return "locked";
    const result = await fetchFullContent(id, now.edition);
    if (!result.ok || result.content.access !== "full") return "unreachable";
    await keep(result.content, loaded.book.paid);
    void load(now.edition, now.chapters.flatMap((c) => c.units).at(-1)?.id);
    return "unlocked";
  };

  const canLoad = !!id && authReady && settingsReady && books.length > 0;
  useEffect(() => {
    if (canLoad) void load(params.edition === "ar" || params.edition === "en" ? params.edition : undefined, params.passage);
    const token = turn;
    return () => {
      token.current++;
    };
    // Once per book; later catalogue refreshes must not reload the page being read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, canLoad, params.passage]);

  /* ---------------------------------------------------------------- derived */

  const content = loaded?.content ?? null;
  const chapters = useMemo<ReaderRow[][]>(() => {
    if (!content) return [];
    const out: ReaderRow[][] = [];
    for (const row of buildRows(content)) {
      if (row.kind === "chapter") out.push([row]);
      else out[out.length - 1].push(row);
    }
    return out;
  }, [content]);
  const total = useMemo(() => (content ? countUnits(content) : 0), [content]);
  const edition = content?.edition ?? "en";
  const marksHere = useMemo(() => bookmarks.filter((b) => b.edition === edition), [bookmarks, edition]);
  const notesHere = useMemo(() => highlights.filter((h) => h.edition === edition), [highlights, edition]);
  const highlightMap = useMemo(() => new Map(notesHere.map((h) => [h.unitId, h])), [notesHere]);
  const bookmarkSet = useMemo(() => new Set(marksHere.map((b) => b.unitId)), [marksHere]);
  const searchable = useMemo(() => (content && panel === "search" ? searchablePassages(content, arabicUi) : []), [content, panel, arabicUi]);
  const hits = useMemo(() => (query.trim() ? searchPassages(searchable, query) : []), [searchable, query]);

  const percent = position ? percentRead(position.endUnitIndex, total) : 0;
  const excerpt = !!content?.bundled && content.access === "full";

  useEffect(() => {
    if (!position || !content || !loaded) return;
    const here = `${position.unitId}|${position.fraction ?? 0}`;
    if (openedAt.current === null) openedAt.current = loaded.resumed ? here : "";
    if (openedAt.current === here) return;
    openedAt.current = "";
    const timer = setTimeout(() => {
      void saveProgress({
        bookId: id,
        edition: content.edition,
        unitId: position.unitId ?? "",
        fraction: position.fraction,
        chapterId: content.chapters[position.chapterIndex].id,
        // An offline excerpt says nothing about how much of the book has been read.
        percent: excerpt ? loaded.knownPercent : percent,
        sample: content.access === "sample" || undefined,
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [position, content, loaded, id, percent, excerpt]);

  // Changes synced from another device while the book is open.
  const reading = useRef({ edition, unitId: position?.unitId });
  reading.current = { edition, unitId: position?.unitId };
  useEffect(
    () =>
      onReadingChange((change) => {
        if (change !== "remote") return;
        void Promise.all([getBookmarks(id), getHighlights(id), getProgress(id)]).then(([marks, notes, place]) => {
          setBookmarks(marks);
          setHighlights(notes);
          // Synced records are clean; one waiting to be sent is this device's own place.
          if (place?.dirty === false && place.edition === reading.current.edition && place.unitId && place.unitId !== reading.current.unitId) setNewer(place);
        });
      }),
    [id],
  );

  const locate = useCallback((unitId: string) => chapters.findIndex((rows) => rows.some((r) => r.kind === "passage" && r.passage.id === unitId)), [chapters]);
  const jump = (unitId: string) => {
    const chapter = locate(unitId);
    if (chapter < 0) return;
    view.current?.goTo(chapter, unitId);
    setPanel(null);
    setChrome(false);
    setFlash(unitId);
    setTimeout(() => setFlash((f) => (f === unitId ? null : f)), 2000);
  };
  const unitAt = (index: number) => {
    for (const rows of chapters) for (const r of rows) if (r.kind === "passage" && r.unitIndex === index) return r;
    return null;
  };

  const bookmark = async (target: { unitId: string; chapterId: string; label: string }) => setBookmarks(await toggleBookmark(id, { ...target, edition, label: target.label.slice(0, 160) }));

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));

  /* ---------------------------------------------------------------- states without text */

  if (!loaded || !content) {
    const message = failure === "offline" ? [t("readerOffline"), t("readerOfflineBody")] : failure === "signin-required" ? [t("readerSignIn"), t("signInHelp")] : failure === "not-found" ? [t("notFound"), ""] : [t("readerUnavailable"), t("readerUnavailableBody")];
    return (
      <View style={{ flex: 1, backgroundColor: palette.background, paddingTop: insets.top + 4 }}>
        <StatusBar style={palette.dark ? "light" : "dark"} />
        <IconButton icon={isRTL ? "chevron-forward" : "chevron-back"} label={t("back")} onPress={goBack} color={palette.text} style={{ marginHorizontal: 8, alignSelf: isRTL ? "flex-end" : "flex-start" }} />
        <View style={{ flex: 1, justifyContent: "center", paddingBottom: 60 }}>
          {failure ? (
            <EmptyState
              icon={failure === "offline" ? "cloud-offline-outline" : failure === "signin-required" ? "lock-closed-outline" : "book-outline"}
              title={message[0]}
              body={message[1]}
              action={failure === "signin-required" ? t("signInOrCreate") : failure === "not-found" ? t("goHome") : t("retry")}
              onAction={() => (failure === "signin-required" ? router.replace({ pathname: "/account", params: { book: id } }) : failure === "not-found" ? router.replace("/") : void load(params.edition === "ar" || params.edition === "en" ? params.edition : undefined))}
            />
          ) : (
            <ActivityIndicator color={palette.accent} />
          )}
        </View>
      </View>
    );
  }

  /* ---------------------------------------------------------------- reading */

  const { book } = loaded;
  const title = displayTitle(book, arabicUi);
  const chapter = content.chapters[position?.chapterIndex ?? loaded.start.chapterIndex];
  const chapterName = chapterTitle(chapter, content.language, arabicUi);
  const scrubbed = preview !== null ? unitAt(preview) : null;
  const currentText = () => chapter.units.find((u) => u.id === position?.unitId);
  const bookmarkedHere = !!position?.unitId && bookmarkSet.has(position.unitId);
  const shareText = passage ? [passage.passage.arabicVowelled ?? passage.passage.arabic, passage.passage.text, passage.passage.translation].filter(Boolean).join("\n").replace(/\*/g, "") : "";
  const quoteOf = (p: PassageTarget["passage"] | undefined): Quote | null => {
    const versions = p ? quoteVersions(p, content.language, settings.vowels) : [];
    return versions.length ? { book, versions, preferred: settings.mode === "english" || content.language === "en" ? "en" : "ar" } : null;
  };
  const passageChapter = passage ? content.chapters.find((c) => c.id === passage.chapterId) : undefined;

  const ReaderView = settings.layout === "scroll" ? ScrollReader : PagedReader;
  const readerStart = position ? { chapterIndex: position.chapterIndex, unitId: position.unitId ?? undefined, fraction: position.fraction } : loaded.start;

  return (
    <View style={{ flex: 1, backgroundColor: palette.background }}>
      <StatusBar style={palette.dark ? "light" : "dark"} />
      <ReaderView
        ref={view}
        content={content}
        chapters={chapters}
        settings={settings}
        palette={palette}
        arabicUi={arabicUi}
        start={readerStart}
        highlights={highlightMap}
        bookmarks={bookmarkSet}
        flash={flash}
        insets={insets}
        badge={content.access === "sample" ? t("sample") : excerpt ? t("excerpt") : undefined}
        end={content.access === "sample" ? <View style={{ paddingHorizontal: 20 }}><SampleEnd book={book} palette={palette} onUnlock={unlock} /></View> : <EndCard book={book} palette={palette} excerpt={excerpt} onRetry={() => void load(content.edition)} />}
        onPosition={setPosition}
        onTap={() => setChrome((c) => !c)}
        onPassage={setPassage}
      />

      <Animated.View
        pointerEvents={chrome ? "auto" : "none"}
        accessibilityElementsHidden={!chrome}
        importantForAccessibility={chrome ? "auto" : "no-hide-descendants"}
        style={[styles.topBar, { paddingTop: insets.top + 2, backgroundColor: palette.surface, borderColor: palette.line, flexDirection: rowDir(isRTL), opacity: chromeAnim, transform: [{ translateY: chromeAnim.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }] }]}
      >
        <IconButton icon={isRTL ? "chevron-forward" : "chevron-back"} label={t("back")} onPress={goBack} color={palette.text} />
        <Text style={[textStyle("bookTitle", title, "center"), { color: palette.text, flex: 1 }]} numberOfLines={1}>
          {title}
        </Text>
        <IconButton icon="search" size={22} label={t("searchInBook")} onPress={() => setPanel("search")} color={palette.text} />
        <IconButton
          icon={bookmarkedHere ? "bookmark" : "bookmark-outline"}
          size={22}
          label={bookmarkedHere ? t("removeBookmark") : t("bookmark")}
          selected={bookmarkedHere}
          color={bookmarkedHere ? palette.accent : palette.text}
          onPress={() => {
            const unit = currentText();
            if (unit) void bookmark({ unitId: unit.id, chapterId: chapter.id, label: mainText(unit) });
          }}
        />
      </Animated.View>

      <Animated.View
        pointerEvents={chrome ? "auto" : "none"}
        accessibilityElementsHidden={!chrome}
        importantForAccessibility={chrome ? "auto" : "no-hide-descendants"}
        style={[styles.bottomBar, { paddingBottom: insets.bottom + 6, backgroundColor: palette.surface, borderColor: palette.line, opacity: chromeAnim, transform: [{ translateY: chromeAnim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}
      >
        <View style={[styles.place, { flexDirection: rowDir(isRTL) }]}>
          <Text style={[textStyle("caption", scrubbed ? chapterTitle(scrubbed.chapter, content.language, arabicUi) : chapterName, undefined, isRTL), { color: palette.text, flex: 1 }]} numberOfLines={1}>
            {scrubbed ? chapterTitle(scrubbed.chapter, content.language, arabicUi) : chapterName}
          </Text>
          <Text style={[type.caption, { color: palette.muted, fontVariant: ["tabular-nums"] }]}>{preview !== null ? percentRead(preview, total) : percent}%</Text>
        </View>
        <Scrubber
          value={position?.unitIndex ?? 0}
          max={Math.max(0, total - 1)}
          color={palette.accent}
          track={palette.line}
          rtl={turnsRtl(content.language)}
          label={t("position")}
          onPreview={setPreview}
          onCommit={(index) => {
            const row = unitAt(index);
            if (row) view.current?.goTo(locate(row.passage.id), row.passage.id);
          }}
        />
        <View style={[styles.actions, { flexDirection: rowDir(isRTL) }]}>
          <BarButton icon="list" label={t("contents")} palette={palette} onPress={() => { setTab("contents"); setPanel("contents"); }} />
          <BarButton icon="document-text-outline" label={t("notes")} palette={palette} onPress={() => { setTab("notes"); setPanel("contents"); }} />
          <BarButton icon="text" label={t("aaTitle")} palette={palette} onPress={() => setPanel("display")} />
        </View>
      </Animated.View>

      {newer && locate(newer.unitId) >= 0 ? (
        <View style={[styles.newer, { top: insets.top + 60, backgroundColor: palette.surface, borderColor: palette.line, flexDirection: rowDir(isRTL) }]} accessibilityLiveRegion="polite">
          <Text style={[type.caption, { color: palette.text, flex: 1, textAlign: isRTL ? "right" : "left" }]}>
            {t("newerPlace")} ({Math.round(newer.percent)}%)
          </Text>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            style={styles.newerAction}
            onPress={() => {
              view.current?.goTo(locate(newer.unitId), newer.unitId);
              setNewer(null);
            }}
          >
            <Text style={[type.label, { color: palette.accent }]}>{t("goThere")}</Text>
          </Pressable>
          <IconButton icon="close" size={20} label={t("close")} color={palette.muted} onPress={() => setNewer(null)} />
        </View>
      ) : null}

      <Sheet visible={panel === "display"} onClose={() => setPanel(null)} colors={palette} title={t("aaTitle")}>
        {book.editions.length > 1 ? (
          <Segmented
            value={content.edition}
            onChange={(next) => {
              setPanel(null);
              if (next !== content.edition) void load(next);
            }}
            colors={{ track: palette.line, thumb: palette.accent, text: palette.text, activeText: palette.accentText }}
            options={book.editions.map((e) => ({ value: e, label: e === "ar" ? t("editionArabic") : t("editionEnglish") }))}
          />
        ) : null}
        <ReaderSettingsControls settings={settings} onChange={setSettings} palette={palette} showMode={content.hasTranslation} showVowels={content.language === "ar"} showArabicSize={content.language === "ar"} arabicBook={content.language === "ar"} />
      </Sheet>

      <Sheet
        visible={panel === "contents"}
        onClose={() => {
          setPanel(null);
          setQuote(null);
        }}
        colors={palette}
        title={quote ? t("shareQuote") : title}
      >
        {quote ? <ShareQuote quote={quote} palette={palette} /> : (
          <>
            <Segmented value={tab} onChange={setTab} colors={{ track: palette.line, thumb: palette.accent, text: palette.text, activeText: palette.accentText }} options={[{ value: "contents", label: t("contents") }, { value: "bookmarks", label: t("bookmarks") }, { value: "notes", label: t("notes") }]} />
            <View style={{ height: 8 }} />
            {tab === "contents"
              ? content.chapters.map((c, i) => {
                  const active = i === position?.chapterIndex;
                  const label = chapterTitle(c, content.language, arabicUi);
                  const minutes = Math.ceil(chapterMinutes(c));
                  return (
                    <Entry
                      key={c.id}
                      palette={palette}
                      active={active}
                      onPress={() => {
                        view.current?.goTo(i);
                        setPanel(null);
                        setChrome(false);
                      }}
                    >
                      <Text style={[textStyle("body", label, undefined, isRTL), { color: active ? palette.accent : palette.text }]}>{label}</Text>
                      <Text style={[type.caption, { color: palette.muted, textAlign: hasArabic(label) || isRTL ? "right" : "left" }]}>{c.pdfOnly ? t("pdfOnly") : t(minutes <= 1 ? "minutesOne" : "minutes", { n: minutes })}</Text>
                    </Entry>
                  );
                })
              : null}
            {tab === "contents" && content.source ? <EditionNote source={content.source} palette={palette} /> : null}
            {tab === "bookmarks" ? marksHere.map((b) => <SavedPassage key={b.unitId} label={b.label} chapter={content.chapters.find((c) => c.id === b.chapterId)} content={content} palette={palette} onPress={() => jump(b.unitId)} />) : null}
            {tab === "bookmarks" && !marksHere.length ? <EmptyLine text={t("noBookmarks")} palette={palette} /> : null}
            {tab === "notes" ? notesHere.map((h) => <SavedPassage key={h.unitId} label={h.label} note={h.note} fill={HIGHLIGHT_FILL[h.color]} chapter={content.chapters.find((c) => c.id === h.chapterId)} content={content} palette={palette} onPress={() => jump(h.unitId)} onShare={() => setQuote(quoteOf(content.chapters.flatMap((c) => c.units).find((u) => u.id === h.unitId)))} />) : null}
            {tab === "notes" && !notesHere.length ? <EmptyLine text={t("noNotes")} palette={palette} /> : null}
          </>
        )}
      </Sheet>

      <Sheet visible={panel === "search"} onClose={() => setPanel(null)} colors={palette} title={t("searchInBook")}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t("searchInBookPlaceholder")}
          placeholderTextColor={palette.muted}
          accessibilityLabel={t("searchInBook")}
          autoFocus
          autoCorrect={false}
          style={[styles.search, { borderColor: palette.line, color: palette.text, backgroundColor: palette.background, textAlign: isRTL ? "right" : "left" }]}
        />
        <Text style={[type.caption, { color: palette.muted, marginBottom: 6, textAlign: isRTL ? "right" : "left" }]}>{query.trim() ? (hits.length ? t(hits.length === 1 ? "matchesOne" : "matches", { n: hits.length === 100 ? "100+" : hits.length }) : t("noMatches")) : t("searchHint")}</Text>
        {hits.map((hit) => (
          <SavedPassage key={hit.unitId} label={hit.snippet} chapter={content.chapters.find((c) => c.id === hit.chapterId)} content={content} palette={palette} onPress={() => jump(hit.unitId)} />
        ))}
      </Sheet>

      <PassageSheet
        text={passage ? mainText(passage.passage) : null}
        shareText={shareText}
        quote={quoteOf(passage?.passage)}
        source={[title, passageChapter ? chapterTitle(passageChapter, content.language, arabicUi) : "", t("appName")].filter(Boolean).join(", ") + (passage ? `\n${passageUrl(id, edition, passage.passage.id)}` : "")}
        highlight={passage ? highlightMap.get(passage.passage.id) : undefined}
        bookmarked={!!passage && bookmarkSet.has(passage.passage.id)}
        palette={palette}
        onClose={() => setPassage(null)}
        onHighlight={async (color, note) => {
          if (passage) setHighlights(await saveHighlight(id, { unitId: passage.passage.id, chapterId: passage.chapterId, edition, color, note, label: mainText(passage.passage).slice(0, 160) }));
        }}
        onRemoveHighlight={async () => {
          if (passage) setHighlights(await removeHighlight(id, passage.passage.id, edition));
        }}
        onBookmark={() => {
          if (passage) void bookmark({ unitId: passage.passage.id, chapterId: passage.chapterId, label: mainText(passage.passage) });
        }}
      />
    </View>
  );
}

function BarButton({ icon, label, palette, onPress }: { icon: "list" | "text" | "document-text-outline"; label: string; palette: ReaderPalette; onPress: () => void }) {
  return (
    <View style={styles.barButton}>
      <IconButton icon={icon} label={label} onPress={onPress} color={palette.text} style={styles.barTouch} />
      <Text style={[styles.barLabel, { color: palette.muted }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no">
        {label}
      </Text>
    </View>
  );
}

function Entry({ palette, active, onPress, children }: { palette: ReaderPalette; active?: boolean; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!active }} style={({ pressed }) => [styles.entry, { borderColor: palette.line, backgroundColor: active ? palette.highlight : "transparent", opacity: pressed ? 0.6 : 1 }]}>
      {children}
    </Pressable>
  );
}

function SavedPassage({ label, note, fill, chapter, content, palette, onPress, onShare }: { label: string; note?: string; fill?: string; chapter?: BookContent["chapters"][number]; content: BookContent; palette: ReaderPalette; onPress: () => void; onShare?: () => void }) {
  const { t, language, isRTL } = useSettings();
  const heading = chapter ? chapterTitle(chapter, content.language, language === "ar") : "";
  const entry = (
    <Entry palette={palette} onPress={onPress}>
      {heading ? <Text style={[textStyle("caption", heading), { color: palette.accent }]}>{heading}</Text> : null}
      <Text style={[textStyle("body", label), { color: palette.text, backgroundColor: fill }]} numberOfLines={3}>
        {label.replace(/\*/g, "")}
      </Text>
      {note ? <Text style={[type.caption, { color: palette.secondary, marginTop: 4, textAlign: isRTL ? "right" : "left" }]}>{note}</Text> : null}
    </Entry>
  );
  if (!onShare) return entry;
  return (
    <View style={{ flexDirection: rowDir(isRTL), alignItems: "center" }}>
      <View style={{ flex: 1 }}>{entry}</View>
      <IconButton icon="share-social-outline" size={20} label={t("shareQuote")} color={palette.accent} onPress={onShare} />
    </View>
  );
}

/** Who translated and edited the text: for a classical book this is what makes the edition trustworthy. */
function EditionNote({ source, palette }: { source: NonNullable<BookContent["source"]>; palette: ReaderPalette }) {
  const { t, isRTL } = useSettings();
  const lines = ([[t("translator"), source.translator], [t("editor"), source.editor], [t("editions"), source.edition], [t("printedBy"), source.printer], ["ISBN", source.isbn], ["", source.copyright]] as [string, string | undefined][]).filter(([, v]) => !!v);
  if (!lines.length) return null;
  return (
    <View style={{ paddingTop: 22, gap: 4 }}>
      <Text style={[type.label, { color: palette.text, textAlign: isRTL ? "right" : "left" }]}>{t("aboutEdition")}</Text>
      {lines.map(([label, value]) => (
        <Text key={label} style={[type.caption, { color: palette.muted, textAlign: isRTL ? "right" : "left" }]}>
          {label ? `${label}: ` : ""}
          {value}
        </Text>
      ))}
    </View>
  );
}

function EmptyLine({ text, palette }: { text: string; palette: ReaderPalette }) {
  return <Text style={[type.body, { color: palette.muted, textAlign: "center", paddingVertical: 32, paddingHorizontal: 20 }]}>{text}</Text>;
}

/** After the last passage: what happened, and the one sensible next step. */
function EndCard({ book, palette, excerpt, onRetry }: { book: CatalogBook; palette: ReaderPalette; excerpt: boolean; onRetry: () => void }) {
  const { t, language } = useSettings();
  const { books } = useLibrary();
  const router = useRouter();
  const step = MALIKI_PATH.findIndex((s) => s.bookId === book.id);
  const next = step >= 0 ? books.find((b) => b.id === MALIKI_PATH[step + 1]?.bookId) : undefined;

  let heading = t("endOfBook");
  let body: string | undefined = displayTitle(book, language === "ar");
  let action = { label: t("backToMyBooks"), run: () => router.replace("/my-books") };
  if (excerpt) {
    heading = t("endOfExcerpt");
    body = t("endOfExcerptBody");
    action = { label: t("retry"), run: onRetry };
  } else if (next) {
    body = t("nextUp", { title: displayTitle(next, language === "ar") });
    action = { label: t("openNext"), run: () => router.replace({ pathname: "/book/[id]", params: { id: next.id } }) };
  }
  return (
    <View style={styles.end}>
      <Text style={[textStyle("title", heading, "center"), { color: palette.text }]}>{heading}</Text>
      <Text style={[type.body, { color: palette.muted, textAlign: "center" }]}>{body}</Text>
      <Button label={action.label} onPress={action.run} style={{ marginTop: 14, backgroundColor: palette.accent, borderColor: palette.accent }} />
    </View>
  );
}

const styles = StyleSheet.create({
  newer: { position: "absolute", left: 16, right: 16, maxWidth: 560, alignSelf: "center", borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 14, alignItems: "center", gap: 6, elevation: 4 },
  newerAction: { minHeight: 48, justifyContent: "center" },
  topBar: { position: "absolute", top: 0, left: 0, right: 0, alignItems: "center", paddingHorizontal: 6, paddingBottom: 2, borderBottomWidth: StyleSheet.hairlineWidth },
  bottomBar: { position: "absolute", bottom: 0, left: 0, right: 0, paddingHorizontal: 20, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  place: { alignItems: "center", gap: 12 },
  actions: { justifyContent: "space-around" },
  barButton: { alignItems: "center", minWidth: 88 },
  barTouch: { width: 88, height: TOUCH + 8, paddingBottom: 18 },
  barLabel: { fontSize: 12, lineHeight: 16, marginTop: -20, marginBottom: 4 },
  entry: { minHeight: TOUCH, justifyContent: "center", paddingVertical: 10, paddingHorizontal: 8, marginHorizontal: -8, borderBottomWidth: StyleSheet.hairlineWidth },
  search: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, minHeight: 50, fontSize: 16, marginTop: 6, marginBottom: 8 },
  end: { alignItems: "center", gap: 8, paddingHorizontal: 32 },
});
