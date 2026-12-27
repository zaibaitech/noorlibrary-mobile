import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  ScrollView,
  TextInput,
  View,
  useColorScheme,
  type ViewToken,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { fetchBook, fetchBookContent } from "../../src/api/mobileApi";
import type { BookContent, BookDetails, Edition } from "../../src/api/types";
import { percentRead } from "../../src/lib/access";
import {
  buildRows,
  chapterTitle,
  countUnits,
  passageView,
  rowIndexForChapter,
  rowIndexForUnit,
  searchablePassages,
  type ReaderRow,
} from "../../src/lib/readerModel";
import { lineHeightFactor, resolvePalette, type ReaderSettings } from "../../src/lib/readerSettings";
import { searchPassages, stripVowels } from "../../src/lib/search";
import {
  getBookmarks,
  getProgress,
  getReaderSettings,
  markBookOpened,
  saveProgress,
  saveReaderSettings,
  toggleBookmark,
  type Bookmark,
} from "../../src/storage/localStore";
import { ReaderSettingsControls } from "../../src/components/ReaderSettingsControls";
import { useSettings } from "../../src/state/AppProviders";

type Panel = null | "aa" | "contents" | "search";

export default function ReaderScreen() {
  const params = useLocalSearchParams<{ id: string; edition?: string; unit?: string; sample?: string }>();
  const id = params.id;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const systemScheme = useColorScheme();
  const { t, language } = useSettings();

  const [details, setDetails] = useState<BookDetails | null>(null);
  const [edition, setEdition] = useState<Edition>(params.edition === "ar" ? "ar" : "en");
  const [content, setContent] = useState<BookContent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<ReaderSettings | null>(null);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [chrome, setChrome] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  const [contentsTab, setContentsTab] = useState<"contents" | "bookmarks">("contents");
  const [query, setQuery] = useState("");
  const [current, setCurrent] = useState<{ unitId: string; chapterId: string; unitIndex: number } | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [topBarHeight, setTopBarHeight] = useState(0);
  const [bottomBarHeight, setBottomBarHeight] = useState(0);
  const chromeAnim = useRef(new Animated.Value(1)).current;

  // Smoothly fade the top and bottom chrome in and out for distraction-free reading.
  useEffect(() => {
    Animated.timing(chromeAnim, { toValue: chrome ? 1 : 0, duration: 220, useNativeDriver: true }).start();
  }, [chrome, chromeAnim]);

  const listRef = useRef<FlatList<ReaderRow>>(null);
  const pendingUnit = useRef<string | null>(null);
  const restored = useRef(false);

  const palette = resolvePalette(settings?.theme ?? "system", systemScheme === "dark");

  // Load details, settings and content.
  useEffect(() => {
    let active = true;
    if (!id) return;
    (async () => {
      const [bookResult, prefs, saved] = await Promise.all([fetchBook(id), getReaderSettings(), getProgress(id)]);
      if (!active) return;
      setDetails(bookResult.book);
      setSettings(prefs);
      const wanted: Edition =
        params.edition === "ar" || params.edition === "en"
          ? params.edition
          : saved?.edition ?? (bookResult.book?.editions.includes("ar") && !bookResult.book.editions.includes("en") ? "ar" : "en");
      setEdition(wanted);
      pendingUnit.current = params.unit || (saved && saved.edition === wanted ? saved.unitId : null);
      const result = await fetchBookContent(id, { edition: wanted });
      if (!active) return;
      if (result.ok) {
        setContent(result.content);
        setError(null);
        if (bookResult.book) {
          void markBookOpened({
            bookId: id,
            edition: wanted,
            title: bookResult.book.title,
            titleAr: bookResult.book.titleAr,
            author: bookResult.book.author,
            coverUrl: bookResult.book.coverUrl,
            paid: bookResult.book.paid,
          });
        }
      } else {
        setError(result.message);
      }
      setBookmarks(await getBookmarks(id));
      setLoading(false);
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const switchEdition = async (next: Edition) => {
    if (!id || next === edition) return;
    setEdition(next);
    setLoading(true);
    restored.current = false;
    pendingUnit.current = null;
    const result = await fetchBookContent(id, { edition: next });
    if (result.ok) {
      setContent(result.content);
      setError(null);
    } else {
      setContent(null);
      setError(result.message);
    }
    setLoading(false);
  };

  const rows = useMemo(() => (content ? buildRows(content) : []), [content]);
  const totalUnits = useMemo(() => (content ? countUnits(content) : 0), [content]);

  const scrollToRow = useCallback((index: number) => {
    if (index < 0) return;
    try {
      listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.05 });
    } catch {
      // handled by onScrollToIndexFailed
    }
  }, []);

  const jumpToUnit = useCallback(
    (unitId: string) => {
      const index = rowIndexForUnit(rows, unitId);
      if (index < 0) return;
      scrollToRow(index);
      setHighlight(unitId);
      setTimeout(() => setHighlight(null), 2200);
      setPanel(null);
    },
    [rows, scrollToRow],
  );

  // Restore the last passage once rows exist.
  useEffect(() => {
    if (!rows.length || restored.current) return;
    restored.current = true;
    const unit = pendingUnit.current;
    if (unit && rowIndexForUnit(rows, unit) >= 0) {
      setTimeout(() => jumpToUnit(unit), 250);
    }
  }, [rows, jumpToUnit]);

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken<ReaderRow>[] }) => {
    const first = viewableItems.find((v) => v.item.kind === "passage") ?? viewableItems[0];
    if (!first) return;
    const row = first.item;
    if (row.kind === "passage") setCurrent({ unitId: row.passage.id, chapterId: row.chapter.id, unitIndex: row.unitIndex });
    else {
      const next = row.chapter.units[0];
      if (next) setCurrent((prev) => ({ unitId: next.id, chapterId: row.chapter.id, unitIndex: prev?.chapterId === row.chapter.id ? prev.unitIndex : 0 }));
    }
  }).current;

  // Save progress (debounced).
  useEffect(() => {
    if (!current || !id || !content) return;
    const timer = setTimeout(() => {
      void saveProgress({ bookId: id, edition, unitId: current.unitId, chapterId: current.chapterId, percent: percentRead(current.unitIndex, totalUnits) });
    }, 600);
    return () => clearTimeout(timer);
  }, [current, id, edition, content, totalUnits]);

  const updateSettings = (next: ReaderSettings) => {
    setSettings(next);
    void saveReaderSettings(next);
  };

  const currentBookmarked = !!current && bookmarks.some((b) => b.unitId === current.unitId && b.edition === edition);

  const onToggleBookmark = async () => {
    if (!current || !id || !content) return;
    const chapter = content.chapters.find((c) => c.id === current.chapterId);
    const passage = chapter?.units.find((u) => u.id === current.unitId);
    const label = (passage?.arabic ?? passage?.text ?? passage?.translation ?? current.unitId).slice(0, 120);
    setBookmarks(await toggleBookmark(id, { unitId: current.unitId, chapterId: current.chapterId, edition, label }));
  };

  const hits = useMemo(() => (content && query.trim() ? searchPassages(searchablePassages(content, language === "ar"), query) : []), [content, query, language]);

  const percent = current ? percentRead(current.unitIndex, totalUnits) : 0;
  const title = details ? (language === "ar" && details.titleAr ? details.titleAr : details.title) : "";
  const bilingual = !!content?.hasTranslation || (!!details && details.editions.length > 1 && !!content?.hasTranslation);

  if (loading || !settings) {
    return (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <ActivityIndicator color={palette.accent} />
      </View>
    );
  }

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));

  return (
    <View style={{ flex: 1, backgroundColor: palette.background }}>
      {error || !content ? (
        <View style={[styles.center, { padding: 24 }]}>
          <Text style={{ color: palette.text, textAlign: "center", fontSize: 16 }}>{error ?? t("notFound")}</Text>
          <Pressable onPress={goBack} style={[styles.smallButton, { borderColor: palette.accent }]}>
            <Text style={{ color: palette.accent, fontWeight: "700" }}>{t("back")}</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={rows}
          keyExtractor={(row) => row.key}
          contentContainerStyle={{
            // Keep the text clear of the (overlay) top bar and bottom scrubber, plus the safe areas.
            paddingTop: Math.max(topBarHeight, insets.top + 56) + 12,
            paddingBottom: Math.max(bottomBarHeight, insets.bottom + 96) + 28,
            paddingHorizontal: 24,
          }}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={{ itemVisiblePercentThreshold: 10 }}
          onScrollToIndexFailed={({ index, averageItemLength }) => {
            listRef.current?.scrollToOffset({ offset: Math.max(0, index * (averageItemLength || 120)), animated: false });
            setTimeout(() => listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.05 }), 120);
          }}
          initialNumToRender={12}
          windowSize={9}
          ListHeaderComponent={
            <View style={{ gap: 8, marginBottom: 8 }}>
              {content.access === "sample" ? <Banner text={t("sampleBanner")} palette={palette} /> : null}
              {content.bundled ? <Banner text={t("bundledBanner")} palette={palette} /> : null}
              {details && details.editions.length > 1 ? (
                <View style={styles.editionRow}>
                  {details.editions.map((e) => (
                    <Pressable
                      key={e}
                      onPress={() => switchEdition(e)}
                      style={[styles.editionChip, { borderColor: e === edition ? palette.accent : palette.line, backgroundColor: e === edition ? palette.accent : "transparent" }]}
                    >
                      <Text style={{ color: e === edition ? palette.accentText : palette.text }}>{e === "ar" ? t("editionArabic") : t("editionEnglish")}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          }
          ListFooterComponent={
            <Text style={{ color: palette.muted, textAlign: "center", marginTop: 30 }}>
              {content.bundled && content.totalChapters && content.totalChapters > content.chapters.length
                ? ""
                : content.access === "sample"
                  ? t("endOfSample")
                  : t("endOfBook")}
            </Text>
          }
          renderItem={({ item }) =>
            item.kind === "chapter" ? (
              <Pressable onPress={() => setChrome((c) => !c)}>
                <ChapterHeading row={item} content={content} settings={settings} palette={palette} preferArabicUi={language === "ar"} />
              </Pressable>
            ) : (
              <PassageRow
                row={item}
                language={content.language}
                settings={settings}
                palette={palette}
                bookmarked={bookmarks.some((b) => b.unitId === item.passage.id && b.edition === edition)}
                highlighted={highlight === item.passage.id}
                onPress={() => setChrome((c) => !c)}
              />
            )
          }
        />
      )}

      {!error && content ? (
        <Animated.View
          pointerEvents={chrome ? "auto" : "none"}
          onLayout={(e) => setTopBarHeight(e.nativeEvent.layout.height)}
          style={[
            styles.topBar,
            {
              paddingTop: insets.top + 6,
              backgroundColor: palette.surface,
              borderBottomColor: palette.line,
              opacity: chromeAnim,
              transform: [{ translateY: chromeAnim.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }],
            },
          ]}
        >
          <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel={t("back")} style={styles.iconBtn}>
            <Ionicons name="arrow-back" size={24} color={palette.text} />
          </Pressable>
          <Text style={[styles.topTitle, { color: palette.text }]} numberOfLines={1}>
            {title}
          </Text>
          <Pressable
            onPress={() => {
              setQuery("");
              setPanel("search");
            }}
            accessibilityRole="button"
            accessibilityLabel={t("search")}
            style={styles.iconBtn}
          >
            <Ionicons name="search" size={22} color={palette.text} />
          </Pressable>
          <Pressable
            onPress={() => {
              setContentsTab("contents");
              setPanel("contents");
            }}
            accessibilityRole="button"
            accessibilityLabel={t("contents")}
            style={styles.iconBtn}
          >
            <Ionicons name="list" size={24} color={palette.text} />
          </Pressable>
        </Animated.View>
      ) : null}

      {content ? (
        <Animated.View
          pointerEvents={chrome ? "auto" : "none"}
          onLayout={(e) => setBottomBarHeight(e.nativeEvent.layout.height)}
          style={[
            styles.bottomBar, { paddingBottom: insets.bottom + 8,
              backgroundColor: palette.surface,
              borderTopColor: palette.line,
              opacity: chromeAnim,
              transform: [{ translateY: chromeAnim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
            },
          ]}
        >
          <View style={styles.sliderRow}>
            <PositionSlider
              value={current?.unitIndex ?? 0}
              max={Math.max(0, totalUnits - 1)}
              color={palette.accent}
              track={palette.line}
              onChange={(index) => {
                const row = rows.find((r) => r.kind === "passage" && r.unitIndex === index);
                if (row && row.kind === "passage") scrollToRow(rowIndexForUnit(rows, row.passage.id));
              }}
            />
            <Text style={{ color: palette.muted, fontSize: 12, minWidth: 42, textAlign: "right" }}>{percent}%</Text>
          </View>
          <View style={styles.bottomActions}>
            <Pressable onPress={() => setPanel("aa")} accessibilityRole="button" accessibilityLabel={t("aaTitle")} style={styles.iconBtn}>
              <Text style={{ color: palette.text, fontSize: 18, fontWeight: "700" }}>Aa</Text>
            </Pressable>
            <Text style={{ color: palette.muted, fontSize: 12, flex: 1, textAlign: "center" }} numberOfLines={1}>
              {current ? chapterTitle(content.chapters.find((c) => c.id === current.chapterId) ?? content.chapters[0], content.language, language === "ar") : ""}
            </Text>
            <Pressable onPress={onToggleBookmark} accessibilityRole="button" accessibilityLabel={t("bookmark")} style={styles.iconBtn}>
              <Ionicons name={currentBookmarked ? "bookmark" : "bookmark-outline"} size={22} color={currentBookmarked ? palette.accent : palette.text} />
            </Pressable>
          </View>
        </Animated.View>
      ) : null}

      {/* Aa settings sheet */}
      <Sheet visible={panel === "aa"} onClose={() => setPanel(null)} palette={palette} title={t("aaTitle")} closeLabel={t("close")}>
        <ReaderSettingsControls
          settings={settings}
          onChange={updateSettings}
          textColor={palette.text}
          mutedColor={palette.muted}
          accent={palette.accent}
          line={palette.line}
          surface={palette.background}
          showMode={bilingual}
          showVowels={content?.language === "ar"}
        />
      </Sheet>

      {/* Contents & bookmarks */}
      <Sheet visible={panel === "contents"} onClose={() => setPanel(null)} palette={palette} title={t("contents")} closeLabel={t("close")}>
        <View style={styles.tabsRow}>
          {(["contents", "bookmarks"] as const).map((tab) => (
            <Pressable key={tab} onPress={() => setContentsTab(tab)} style={[styles.tab, { borderBottomColor: contentsTab === tab ? palette.accent : "transparent" }]}>
              <Text style={{ color: contentsTab === tab ? palette.accent : palette.muted, fontWeight: "700" }}>{tab === "contents" ? t("contents") : t("bookmarks")}</Text>
            </Pressable>
          ))}
        </View>
        {contentsTab === "contents" ? (
          (content?.chapters ?? []).map((chapter) => {
            const active = current?.chapterId === chapter.id;
            const label = chapterTitle(chapter, content?.language ?? edition, language === "ar");
            return (
              <Pressable
                key={chapter.id}
                onPress={() => {
                  scrollToRow(rowIndexForChapter(rows, chapter.id));
                  setPanel(null);
                }}
                style={[styles.listItem, { borderBottomColor: palette.line, backgroundColor: active ? palette.highlight : "transparent" }]}
              >
                {chapter.partEn || chapter.partAr ? (
                  <Text style={{ color: palette.muted, fontSize: 11 }}>{content?.language === "ar" ? chapter.partAr ?? chapter.partEn : chapter.partEn ?? chapter.partAr}</Text>
                ) : null}
                <Text style={[{ color: active ? palette.accent : palette.text, fontSize: 15 }, content?.language === "ar" && styles.arabicSmall]}>{label}</Text>
                {chapter.pdfOnly ? <Text style={{ color: palette.muted, fontSize: 12 }}>{t("pdfOnly")}</Text> : null}
              </Pressable>
            );
          })
        ) : bookmarks.filter((b) => b.edition === edition).length === 0 ? (
          <Text style={{ color: palette.muted, padding: 16 }}>{t("noBookmarks")}</Text>
        ) : (
          bookmarks
            .filter((b) => b.edition === edition)
            .map((b) => (
              <Pressable key={b.unitId} onPress={() => jumpToUnit(b.unitId)} style={[styles.listItem, { borderBottomColor: palette.line }]}>
                <Text style={[{ color: palette.text }, content?.language === "ar" && styles.arabicSmall]} numberOfLines={2}>
                  {b.label}
                </Text>
              </Pressable>
            ))
        )}
      </Sheet>

      {/* In-book search */}
      <Sheet visible={panel === "search"} onClose={() => setPanel(null)} palette={palette} title={t("searchInBook")} closeLabel={t("close")}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t("searchInBook")}
          placeholderTextColor={palette.muted}
          autoFocus
          autoCorrect={false}
          style={[styles.searchInput, { borderColor: palette.line, color: palette.text, backgroundColor: palette.background }]}
        />
        <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 6 }}>{t("searchHint")}</Text>
        {query.trim() && hits.length === 0 ? <Text style={{ color: palette.muted, paddingVertical: 12 }}>{t("noMatches")}</Text> : null}
        {hits.map((hit) => (
          <Pressable key={hit.unitId} onPress={() => jumpToUnit(hit.unitId)} style={[styles.listItem, { borderBottomColor: palette.line }]}>
            <Text style={{ color: palette.accent, fontSize: 12 }}>{hit.chapterTitle}</Text>
            <Text style={[{ color: palette.text, marginTop: 2 }, content?.language === "ar" && styles.arabicSmall]} numberOfLines={3}>
              {hit.snippet}
            </Text>
          </Pressable>
        ))}
      </Sheet>
    </View>
  );
}

function Banner({ text, palette }: { text: string; palette: ReturnType<typeof resolvePalette> }) {
  return (
    <View style={[styles.banner, { backgroundColor: palette.highlight }]}>
      <Text style={{ color: palette.secondary, fontSize: 13 }}>{text}</Text>
    </View>
  );
}

function normalizeHeading(value: string | undefined | null) {
  return (value ?? "")
    .replace(/[\s\u064B-\u065F\u0670]+/g, " ")
    .replace(/[.:：،,;؛]+$/g, "")
    .trim()
    .toLowerCase();
}

function ChapterHeading({
  row,
  content,
  settings,
  palette,
  preferArabicUi,
}: {
  row: Extract<ReaderRow, { kind: "chapter" }>;
  content: BookContent;
  settings: ReaderSettings;
  palette: ReturnType<typeof resolvePalette>;
  preferArabicUi: boolean;
}) {
  const { chapter, index } = row;
  const showArabic = content.language === "ar" && settings.mode !== "english" && !!chapter.headingAr;
  const showEnglish = !!chapter.headingEn && (content.language !== "ar" || settings.mode !== "arabic" || !chapter.headingAr);
  const arabicHeading = showArabic ? (settings.vowels ? chapter.headingAr : stripVowels(chapter.headingAr ?? "")) : undefined;
  const englishHeading = showEnglish ? chapter.headingEn : undefined;
  const fallbackHeading = !showArabic && !showEnglish ? chapterTitle(chapter, content.language, preferArabicUi) : undefined;

  // The part label is only an eyebrow when it says something different from the chapter title.
  // Some books store the same string in partEn and headingEn (e.g. "Part 1: An Introduction ..."), which printed the title twice.
  const rawPart = content.language === "ar" && chapter.partAr ? chapter.partAr : chapter.partEn || chapter.partAr;
  const part = normalizeHeading(rawPart);
  const duplicatesTitle = [arabicHeading, englishHeading, fallbackHeading, chapter.headingEn, chapter.headingAr].some(
    (h) => !!h && normalizeHeading(h) === part,
  );
  const partLabel = part && !duplicatesTitle ? rawPart : undefined;
  const partIsArabic = !!partLabel && /[\u0600-\u06FF]/.test(partLabel);

  return (
    <View style={styles.chapter}>
      {index > 0 ? (
        <View style={styles.chapterBreak} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.chapterBreakLine, { backgroundColor: palette.line }]} />
          <Text style={[styles.chapterBreakMark, { color: palette.muted }]}>✦</Text>
          <View style={[styles.chapterBreakLine, { backgroundColor: palette.line }]} />
        </View>
      ) : null}
      {partLabel ? (
        <Text style={[styles.chapterEyebrow, { color: palette.muted }, partIsArabic && { fontFamily: "ScheherazadeNew_400Regular", fontSize: 15, letterSpacing: 0 }]}>
          {partLabel}
        </Text>
      ) : null}
      {arabicHeading ? (
        <Text
          accessibilityRole="header"
          style={[styles.arabicHeading, { color: palette.text, fontSize: settings.arabicSize + 2, lineHeight: Math.round((settings.arabicSize + 2) * 1.9) }]}
        >
          {arabicHeading}
        </Text>
      ) : null}
      {englishHeading ? (
        <Text
          accessibilityRole="header"
          style={[
            styles.englishHeading,
            {
              color: showArabic ? palette.secondary : palette.text,
              fontSize: showArabic ? settings.translationSize + 2 : settings.translationSize + 6,
              lineHeight: Math.round((showArabic ? settings.translationSize + 2 : settings.translationSize + 6) * 1.35),
            },
          ]}
        >
          {englishHeading}
        </Text>
      ) : null}
      {fallbackHeading ? (
        <Text accessibilityRole="header" style={[styles.englishHeading, { color: palette.text, fontSize: settings.translationSize + 6 }]}>
          {fallbackHeading}
        </Text>
      ) : null}
      <View style={[styles.chapterUnderline, { backgroundColor: palette.line }]} />
    </View>
  );
}

function PassageRow({
  row,
  language,
  settings,
  palette,
  bookmarked,
  highlighted,
  onPress,
}: {
  row: Extract<ReaderRow, { kind: "passage" }>;
  language: Edition;
  settings: ReaderSettings;
  palette: ReturnType<typeof resolvePalette>;
  bookmarked: boolean;
  highlighted: boolean;
  onPress: () => void;
}) {
  const view = passageView(row.passage, language, { vowels: settings.vowels, mode: settings.mode });
  const factor = lineHeightFactor(settings.lineSpacing);
  const proseArabic = language === "ar";
  return (
    <Pressable onPress={onPress} style={[styles.passage, highlighted && { backgroundColor: palette.highlight, borderRadius: 8 }]}>
      {bookmarked ? <Ionicons name="bookmark" size={14} color={palette.accent} style={styles.bookmarkMark} /> : null}
      {view.heading ? (
        <Text style={[styles.subheading, { color: palette.text, fontSize: settings.translationSize + 2 }, proseArabic && styles.arabicSubheading]}>{view.heading}</Text>
      ) : null}
      {view.arabic ? (
        <Text
          style={{
            fontFamily: "ScheherazadeNew_400Regular",
            color: palette.text,
            fontSize: settings.arabicSize,
            // Generous line height so vowel marks never touch the line above or below.
            lineHeight: Math.round(settings.arabicSize * factor),
            textAlign: "right",
            writingDirection: "rtl",
            paddingVertical: 2,
          }}
        >
          {view.item && row.passage.number ? "" : ""}
          {view.arabic}
        </Text>
      ) : null}
      {view.rows ? (
        <View style={[styles.table, { borderColor: palette.line }]}>
          {view.rows.map((cells, i) => (
            <View key={i} style={[styles.tableRow, { borderBottomColor: palette.line, backgroundColor: i === 0 ? palette.highlight : "transparent" }]}>
              {cells.map((cell, j) => (
                <Text key={j} style={{ flex: 1, color: palette.text, fontSize: settings.translationSize, padding: 6, fontWeight: i === 0 ? "700" : "400" }}>
                  {cell}
                </Text>
              ))}
            </View>
          ))}
        </View>
      ) : view.english ? (
        <Text
          style={{
            fontFamily: "Literata_400Regular",
            color: view.arabic ? palette.secondary : palette.text,
            fontSize: view.arabic ? settings.translationSize : Math.max(settings.translationSize, 15),
            lineHeight: Math.round((view.arabic ? settings.translationSize : Math.max(settings.translationSize, 15)) * (factor - 0.35)),
            marginTop: view.arabic ? 6 : 0,
            textAlign: view.signature ? "right" : "left",
            writingDirection: "ltr",
          }}
        >
          {view.item ? "• " : ""}
          {view.english}
        </Text>
      ) : null}
      {view.references?.length ? (
        <Text style={{ color: palette.muted, fontSize: 12, textAlign: "right", marginTop: 2 }}>
          {view.references.map((r) => r.surah + " " + r.ayah).join(" · ")}
        </Text>
      ) : null}
      {view.notes?.map((note, i) => (
        <Text key={i} style={{ color: palette.muted, fontSize: 13, lineHeight: 19, marginTop: 4, fontStyle: "italic" }}>
          {note}
        </Text>
      ))}
    </Pressable>
  );
}

function PositionSlider({ value, max, onChange, color, track }: { value: number; max: number; onChange: (v: number) => void; color: string; track: string }) {
  const [width, setWidth] = useState(1);
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const update = (x: number) => {
    const r = Math.max(0, Math.min(1, x / width));
    onChange(Math.round(r * max));
  };
  return (
    <View
      style={styles.slider}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => update(e.nativeEvent.locationX)}
      onResponderMove={(e) => update(e.nativeEvent.locationX)}
      accessibilityRole="adjustable"
    >
      <View style={[styles.sliderTrack, { backgroundColor: track }]} />
      <View style={[styles.sliderFill, { backgroundColor: color, width: `${ratio * 100}%` }]} />
      <View style={[styles.sliderThumb, { backgroundColor: color, left: Math.max(0, ratio * width - 9) }]} />
    </View>
  );
}

function Sheet({
  visible,
  onClose,
  palette,
  title,
  closeLabel,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  palette: ReturnType<typeof resolvePalette>;
  title: string;
  closeLabel: string;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={closeLabel} />
      <View style={[styles.sheet, { backgroundColor: palette.surface, paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.sheetHeader}>
          <Text style={{ color: palette.text, fontSize: 17, fontWeight: "700" }}>{title}</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={closeLabel} style={styles.iconBtn}>
            <Ionicons name="close" size={24} color={palette.text} />
          </Pressable>
        </View>
        <SheetScroll>{children}</SheetScroll>
      </View>
    </Modal>
  );
}

/** Scroll container for sheet content (lists inside are mapped, so a plain ScrollView is fine). */
function SheetScroll({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  smallButton: { marginTop: 16, borderWidth: 1, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 8 },
  topBar: { position: "absolute", top: 0, left: 0, right: 0, flexDirection: "row", alignItems: "center", paddingHorizontal: 6, paddingBottom: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  topTitle: { flex: 1, fontSize: 16, fontWeight: "600", marginHorizontal: 4 },
  iconBtn: { padding: 10, minWidth: 44, alignItems: "center" },
  bottomBar: { position: "absolute", bottom: 0, left: 0, right: 0, paddingHorizontal: 12, paddingTop: 6, borderTopWidth: StyleSheet.hairlineWidth },
  sliderRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  bottomActions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  slider: { flex: 1, height: 32, justifyContent: "center" },
  sliderTrack: { height: 4, borderRadius: 2 },
  sliderFill: { position: "absolute", height: 4, borderRadius: 2, left: 0 },
  sliderThumb: { position: "absolute", width: 18, height: 18, borderRadius: 9 },
  banner: { padding: 10, borderRadius: 8 },
  editionRow: { flexDirection: "row", gap: 8, justifyContent: "center" },
  editionChip: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 6 },
  chapter: { marginTop: 8, marginBottom: 22, paddingHorizontal: 4 },
  chapterBreak: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, marginTop: 36, marginBottom: 34 },
  chapterBreakLine: { height: StyleSheet.hairlineWidth, width: 56 },
  chapterBreakMark: { fontSize: 12, lineHeight: 16 },
  chapterEyebrow: { textAlign: "center", fontSize: 12, lineHeight: 16, letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 10, includeFontPadding: false },
  chapterUnderline: { alignSelf: "center", width: 40, height: StyleSheet.hairlineWidth, marginTop: 16 },
  arabicHeading: { fontFamily: "ScheherazadeNew_700Bold", textAlign: "center", writingDirection: "rtl" },
  englishHeading: { fontFamily: "Literata_600SemiBold", textAlign: "center", marginTop: 4 },
  passage: { paddingVertical: 6, paddingHorizontal: 0 },
  bookmarkMark: { position: "absolute", right: 0, top: 4 },
  subheading: { fontWeight: "700", marginBottom: 6 },
  arabicSubheading: { fontFamily: "ScheherazadeNew_700Bold", textAlign: "right", writingDirection: "rtl", lineHeight: 36 },
  arabicSmall: { fontFamily: "ScheherazadeNew_400Regular", textAlign: "right", writingDirection: "rtl", fontSize: 18, lineHeight: 32 },
  table: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, marginTop: 4 },
  tableRow: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
  sheet: { maxHeight: "78%", borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 16, paddingRight: 6, paddingTop: 6 },
  tabsRow: { flexDirection: "row", gap: 18, marginBottom: 6 },
  tab: { paddingVertical: 8, borderBottomWidth: 2 },
  listItem: { paddingVertical: 12, paddingHorizontal: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  searchInput: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, marginBottom: 6 },
});
