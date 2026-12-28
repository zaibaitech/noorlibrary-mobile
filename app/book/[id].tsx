import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { fetchBook } from "../../src/api/mobileApi";
import type { BookDetails, Edition } from "../../src/api/types";
import { BookCover } from "../../src/components/BookCover";
import { BookShelf, displayAuthor, displayTitle, useOpenBook } from "../../src/components/BookCard";
import { Segmented } from "../../src/components/Chips";
import { BackBar, Button, SectionHeader } from "../../src/components/ui";
import { SUBJECT_LABELS } from "../../src/i18n/strings";
import { bookAccessState } from "../../src/lib/access";
import { MALIKI_PATH } from "../../src/lib/curation";
import { useReading, isFinished } from "../../src/hooks/useReading";
import { ShareBookSheet } from "../../src/share/ShareBookSheet";
import { useAuth, useSettings } from "../../src/state/AppProviders";
import { useLibrary } from "../../src/state/LibraryProvider";
import { GUTTER, radius, rowDir } from "../../src/theme/layout";
import { textStyle, type } from "../../src/theme/type";
import { useAppTheme } from "../../src/theme/useAppTheme";

const CONTENTS_PREVIEW = 6;

export default function BookDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, language, isRTL } = useSettings();
  const theme = useAppTheme();
  const { account, session } = useAuth();
  const { books, ownedIds, savedIds, downloading, download, remove, refreshLibrary } = useLibrary();
  const { progress: places } = useReading();
  const openBook = useOpenBook();
  const [details, setDetails] = useState<BookDetails | null>(null);
  const [checked, setChecked] = useState(false);
  const [edition, setEdition] = useState<Edition | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [allContents, setAllContents] = useState(false);
  const [downloadFailed, setDownloadFailed] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [checkingLibrary, setCheckingLibrary] = useState(false);
  const [libraryNote, setLibraryNote] = useState<string | null>(null);

  // The catalogue already knows most of the page, so it opens at once; details fill in behind it.
  useEffect(() => {
    let active = true;
    if (!id) return;
    setDetails(null);
    setChecked(false);
    setEdition(null);
    setLibraryNote(null);
    void fetchBook(id).then((result) => {
      if (!active) return;
      setDetails(result.book);
      setChecked(true);
    });
    return () => {
      active = false;
    };
  }, [id, session?.access_token]);

  const listed = books.find((b) => b.id === id);
  const book: BookDetails | undefined = details?.id === id ? { ...listed, ...definedOnly(details) } : listed;

  if (!book) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <BackBar />
        <View style={styles.center}>{checked ? <Text style={[type.body, { color: theme.muted }]}>{t("notFound")}</Text> : <ActivityIndicator color={theme.accent} />}</View>
      </View>
    );
  }

  const place = places[book.id];
  const access = bookAccessState(book, { ownedIds, bookId: book.id, signedIn: !!account });
  const arabicUi = language === "ar";
  const title = displayTitle(book, arabicUi);
  const otherTitle = arabicUi ? book.title : book.titleAr;
  const author = displayAuthor(book, arabicUi);
  const description = (arabicUi && book.descriptionAr) || book.description || book.summary;
  const preferred: Edition = place?.edition ?? (arabicUi && book.editions.includes("ar") ? "ar" : book.editions[0] ?? "en");
  const chosen = edition ?? preferred;
  const saved = savedIds.has(book.id);
  const isDownloading = downloading.has(book.id);
  const sections = book.chapters?.length || book.sections;
  const stepIndex = MALIKI_PATH.findIndex((s) => s.bookId === book.id);
  const next = stepIndex >= 0 ? books.find((b) => b.id === MALIKI_PATH[stepIndex + 1]?.bookId) : undefined;
  const more = books.filter((b) => b.authorId === book.authorId && b.id !== book.id);

  const read = () => router.push({ pathname: "/reader/[id]", params: { id: book.id, edition: chosen } });

  const signIn = () => router.push({ pathname: "/account", params: { book: book.id } });
  const checkLibrary = async () => {
    setCheckingLibrary(true);
    setLibraryNote(null);
    const ids = await refreshLibrary();
    setCheckingLibrary(false);
    // When the book is there, the page has already changed to "Read now".
    if (ids === "signed-out") setLibraryNote(t("sessionExpired"));
    else if (ids === "unreachable") setLibraryNote(t("libraryUnreachable"));
    else if (!ids.has(book.id)) setLibraryNote(t("notOnAccount", { email: account?.email ?? "" }));
  };

  const primaryLabel =
    access.primary === "unavailable"
      ? t("comingSoon")
      : access.primary === "sample"
        ? t("readSample")
        : isFinished(place)
          ? t("readAgain")
          : place && !place.sample
            ? `${t("continueAction")} · ${Math.round(place.percent)}%`
            : t("read");

  const facts: [string, string][] = [
    [t("bookLanguage"), book.languages.map((l) => (l === "Arabic" ? t("langArabic") : l === "English" ? t("langEnglish") : l)).join(arabicUi ? "، " : ", ")],
    ...(sections ? [[t("sectionsLabel"), String(sections)] as [string, string]] : []),
    [t("access"), access.owned ? t("owned") : book.paid ? t("paid") : t("free")],
  ];

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <BackBar
        right={
          <Pressable onPress={() => setSharing(true)} accessibilityRole="button" style={({ pressed }) => [styles.share, { flexDirection: rowDir(isRTL), borderColor: theme.line, backgroundColor: theme.surface, opacity: pressed ? 0.6 : 1 }]} hitSlop={5}>
            <Ionicons name="share-social-outline" size={18} color={theme.accent} />
            <Text style={[type.label, { color: theme.accent }]}>{t("share")}</Text>
          </Pressable>
        }
      />
      <ShareBookSheet book={book} visible={sharing} onClose={() => setSharing(false)} />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={styles.hero}>
          <BookCover book={book} width={172} preferArabic={arabicUi} />
          <Text style={[textStyle("title", title, "center"), { color: theme.text, marginTop: 24 }]} accessibilityRole="header">
            {title}
          </Text>
          {otherTitle && otherTitle !== title ? <Text style={[textStyle("heading", otherTitle, "center"), { color: theme.gold, marginTop: 4 }]}>{otherTitle}</Text> : null}
          {book.subtitle ? <Text style={[textStyle("body", book.subtitle, "center"), { color: theme.muted, marginTop: 6 }]}>{book.subtitle}</Text> : null}
          <Pressable
            onPress={() => router.push({ pathname: "/author/[id]", params: { id: book.authorId ?? "" } })}
            accessibilityRole="link"
            accessibilityLabel={`${t("moreByAuthor", { name: author })}`}
            style={[styles.author, { flexDirection: rowDir(isRTL) }]}
          >
            <Text style={[type.label, { color: theme.accent }]}>{author}</Text>
            <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={15} color={theme.accent} />
          </Pressable>
        </View>

        <View style={[styles.facts, { borderColor: theme.line, flexDirection: rowDir(isRTL) }]}>
          {facts.map(([label, value], i) => (
            <View key={label} style={[styles.fact, i > 0 && { borderColor: theme.line, [isRTL ? "borderRightWidth" : "borderLeftWidth"]: StyleSheet.hairlineWidth }]}>
              <Text style={[type.caption, { color: theme.muted }]}>{label}</Text>
              <Text style={[type.label, { color: theme.text, textAlign: "center" }]}>{value}</Text>
            </View>
          ))}
        </View>

        {book.editions.length > 1 ? (
          <View style={{ marginHorizontal: GUTTER, marginTop: 18 }}>
            <Segmented value={chosen} onChange={setEdition} options={book.editions.map((e) => ({ value: e, label: e === "ar" ? t("editionArabic") : t("editionEnglish") }))} />
          </View>
        ) : null}

        {access.fullAccess ? (
          <View style={{ marginHorizontal: GUTTER, marginTop: 14 }}>
            <Button
              kind="outline"
              icon={saved ? "checkmark-circle" : "arrow-down-circle-outline"}
              busy={isDownloading}
              label={isDownloading ? t("downloadingBook") : saved ? t("downloadedRemove") : t("download")}
              onPress={async () => {
                setDownloadFailed(false);
                if (saved) await remove(book.id);
                else if (!(await download(book))) setDownloadFailed(true);
              }}
            />
            {downloadFailed ? <Text style={[type.caption, { color: theme.danger, textAlign: "center", marginTop: 8 }]}>{t("downloadFailed")}</Text> : null}
          </View>
        ) : null}

        {description ? (
          <>
            <SectionHeader title={t("aboutBook")} />
            <Text style={[textStyle("body", description), styles.block, { color: theme.text }]} numberOfLines={expanded ? undefined : 6}>
              {description}
            </Text>
            {!expanded && description.length > 280 ? <TextAction label={t("readMore")} onPress={() => setExpanded(true)} /> : null}
          </>
        ) : null}

        {book.subjects.length ? (
          <View style={[styles.subjects, { flexDirection: rowDir(isRTL) }]}>
            {book.subjects
              .filter((s) => SUBJECT_LABELS[s])
              .map((s) => (
                <Pressable key={s} hitSlop={5} onPress={() => router.push({ pathname: "/browse", params: { subject: s } })} accessibilityRole="button" style={[styles.subject, { backgroundColor: theme.sunken }]}>
                  <Text style={[type.caption, { color: theme.text }]}>{SUBJECT_LABELS[s][language]}</Text>
                </Pressable>
              ))}
          </View>
        ) : null}

        {book.chapters?.length ? (
          <>
            <SectionHeader title={t("contents")} />
            <View style={styles.block}>
              {(allContents ? book.chapters : book.chapters.slice(0, CONTENTS_PREVIEW)).map((c, i) => {
                const label = (arabicUi && c.titleAr) || c.title;
                return (
                  <View key={c.id} style={[styles.chapter, { borderColor: theme.line, flexDirection: rowDir(isRTL) }]}>
                    <Text style={[type.caption, { color: theme.gold, minWidth: 24, fontVariant: ["tabular-nums"], textAlign: isRTL ? "right" : "left" }]}>{i + 1}</Text>
                    <Text style={[textStyle("body", label, undefined, isRTL), { color: theme.text, flex: 1 }]}>{label}</Text>
                  </View>
                );
              })}
            </View>
            {!allContents && book.chapters.length > CONTENTS_PREVIEW ? <TextAction label={t("showAllSections", { n: book.chapters.length })} onPress={() => setAllContents(true)} /> : null}
          </>
        ) : null}

        {next ? (
          <>
            <SectionHeader title={t("nextInPath")} />
            <Pressable onPress={() => openBook(next.id)} accessibilityRole="button" style={[styles.next, { backgroundColor: theme.surface, borderColor: theme.line, flexDirection: rowDir(isRTL) }]}>
              <BookCover book={next} width={56} preferArabic={arabicUi} />
              <View style={{ flex: 1 }}>
                <Text style={[textStyle("bookTitle", displayTitle(next, arabicUi), undefined, isRTL), { color: theme.text }]}>{displayTitle(next, arabicUi)}</Text>
                <Text style={[textStyle("caption", MALIKI_PATH[stepIndex + 1].reason[language], undefined, isRTL), { color: theme.muted, marginTop: 2 }]}>{MALIKI_PATH[stepIndex + 1].reason[language]}</Text>
              </View>
              <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={20} color={theme.muted} />
            </Pressable>
          </>
        ) : null}

        <BookShelf title={t("moreByAuthor", { name: author })} books={more} />
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: theme.surface, borderColor: theme.line, paddingBottom: insets.bottom + 12 }]}>
        <Button label={primaryLabel} icon={access.primary === "unavailable" ? undefined : "book"} disabled={access.primary === "unavailable"} onPress={read} />
        {access.showReaderNotice ? (
          <>
            <Text style={[type.caption, { color: theme.muted, textAlign: "center", marginTop: 10 }]}>{t("sampleNote")}</Text>
            {libraryNote ? (
              <Text style={[type.caption, { color: theme.text, textAlign: "center", marginTop: 6 }]} accessibilityLiveRegion="polite">
                {libraryNote}
              </Text>
            ) : null}
            <Pressable onPress={account ? () => void checkLibrary() : signIn} disabled={checkingLibrary} accessibilityRole="button" accessibilityState={{ busy: checkingLibrary }} style={({ pressed }) => [styles.secondary, { opacity: pressed ? 0.6 : 1 }]}>
              {checkingLibrary ? <ActivityIndicator size="small" color={theme.accent} /> : null}
              <Text style={[type.label, { color: theme.accent }]}>{account ? t("refreshLibrary") : t("alreadyOwn")}</Text>
            </Pressable>
          </>
        ) : null}
      </View>
    </View>
  );
}

function TextAction({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useAppTheme();
  const { isRTL } = useSettings();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[styles.textAction, { alignSelf: isRTL ? "flex-end" : "flex-start" }]}>
      <Text style={[type.label, { color: theme.accent }]}>{label}</Text>
    </Pressable>
  );
}

/** Details from the service win over the catalogue card, except where the service left a field out. */
function definedOnly(book: BookDetails): BookDetails {
  return Object.fromEntries(Object.entries(book).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length))) as BookDetails;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  share: { minHeight: 38, alignItems: "center", gap: 7, paddingHorizontal: 14, marginHorizontal: 8, borderRadius: radius.pill, borderWidth: 1 },
  hero: { alignItems: "center", paddingHorizontal: 28, paddingTop: 8 },
  author: { minHeight: 48, alignItems: "center", gap: 3 },
  facts: { marginHorizontal: GUTTER, marginTop: 6, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  fact: { flex: 1, alignItems: "center", gap: 3, paddingHorizontal: 6 },
  secondary: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: -8 },
  block: { marginHorizontal: GUTTER },
  textAction: { minHeight: 48, justifyContent: "center", marginHorizontal: GUTTER },
  subjects: { flexWrap: "wrap", gap: 8, marginHorizontal: GUTTER, marginTop: 18 },
  subject: { minHeight: 38, paddingHorizontal: 14, justifyContent: "center", borderRadius: 19 },
  chapter: { alignItems: "center", gap: 10, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  next: { marginHorizontal: GUTTER, padding: 14, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, alignItems: "center", gap: 14 },
  footer: { paddingHorizontal: GUTTER, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
});
