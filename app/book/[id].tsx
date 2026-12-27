import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { fetchBook } from "../../src/api/mobileApi";
import type { BookDetails, Edition } from "../../src/api/types";
import { bookAccessState } from "../../src/lib/access";
import { useMyLibrary } from "../../src/hooks/useCatalog";
import { getProgress, type ReadingProgress } from "../../src/storage/localStore";
import { BookCover } from "../../src/components/BookCover";
import { BookBadge, displayTitle } from "../../src/components/BookCard";
import { ChipRow } from "../../src/components/Chips";
import { useAuth, useSettings } from "../../src/state/AppProviders";
import { useAppTheme } from "../../src/theme/useAppTheme";
import { hasArabic } from "../../src/lib/search";

export default function BookDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t, language, isRTL } = useSettings();
  const theme = useAppTheme();
  const { session } = useAuth();
  const { entries } = useMyLibrary();
  const [book, setBook] = useState<BookDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [edition, setEdition] = useState<Edition | null>(null);
  const [progress, setProgress] = useState<ReadingProgress | null>(null);

  useEffect(() => {
    let active = true;
    if (!id) return;
    setLoading(true);
    fetchBook(id).then((result) => {
      if (!active) return;
      setBook(result.book);
      if (result.book) {
        const preferred: Edition = language === "ar" && result.book.editions.includes("ar") ? "ar" : result.book.editions[0] ?? "en";
        setEdition(preferred);
      }
      setLoading(false);
    });
    getProgress(id).then((p) => active && setProgress(p));
    return () => {
      active = false;
    };
  }, [id, language, session?.access_token]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }
  if (!book) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Text style={{ color: theme.muted }}>{t("notFound")}</Text>
      </View>
    );
  }

  const ownedIds = entries.map((e) => e.bookId);
  const access = bookAccessState(book, { ownedIds, bookId: book.id, signedIn: !!session });
  const title = displayTitle(book, language === "ar");
  const align = isRTL ? styles.rtl : null;
  const description = language === "ar" && book.descriptionAr ? book.descriptionAr : book.description ?? book.summary;
  const chosenEdition = edition ?? book.editions[0] ?? "en";

  const openReader = (sample: boolean) =>
    router.push({
      pathname: "/reader/[id]",
      params: { id: book.id, edition: chosenEdition, sample: sample ? "1" : "0", unit: !sample && progress?.edition === chosenEdition ? progress.unitId : "" },
    });

  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <Stack.Screen options={{ title: "" }} />
      <View style={[styles.header, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <BookCover book={book} width={130} preferArabic={language === "ar"} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.text }, hasArabic(title) && styles.arabicTitle, align]}>{title}</Text>
          {book.titleAr && title !== book.titleAr ? <Text style={[styles.arabicTitle, { color: theme.muted }, align]}>{book.titleAr}</Text> : null}
          {book.subtitle ? <Text style={[{ color: theme.muted, marginTop: 4 }, align]}>{book.subtitle}</Text> : null}
          <Text style={[{ color: theme.text, marginTop: 8 }, align]}>{language === "ar" && book.authorAr ? book.authorAr : book.author}</Text>
          <Text style={[{ color: theme.muted, marginTop: 4, fontSize: 13 }, align]}>{book.languages.join(" · ")}</Text>
          <BookBadge book={book} owned={access.owned} />
        </View>
      </View>

      {book.editions.length > 1 ? (
        <View style={{ marginTop: 18, marginHorizontal: -16 }}>
          <Text style={[styles.section, { color: theme.text, paddingHorizontal: 16 }, align]}>{t("editions")}</Text>
          <ChipRow
            value={chosenEdition}
            onChange={setEdition}
            options={book.editions.map((e) => ({ value: e, label: e === "ar" ? t("editionArabic") : t("editionEnglish") }))}
          />
        </View>
      ) : null}

      <View style={{ marginTop: 18, gap: 10 }}>
        {access.primary === "unavailable" ? (
          <View style={[styles.button, { backgroundColor: theme.sunken }]}>
            <Text style={[styles.buttonText, { color: theme.muted }]}>{t("comingSoon")}</Text>
          </View>
        ) : access.primary === "read" ? (
          <Pressable onPress={() => openReader(false)} style={[styles.button, { backgroundColor: theme.accent }]} accessibilityRole="button">
            <Text style={[styles.buttonText, { color: theme.accentText }]}>
              {progress ? t("continueAction") : t("read")}
              {progress ? ` · ${Math.round(progress.percent)}%` : ""}
            </Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => openReader(true)} style={[styles.button, { backgroundColor: theme.accent }]} accessibilityRole="button">
            <Text style={[styles.buttonText, { color: theme.accentText }]}>{t("readSample")}</Text>
          </Pressable>
        )}
      </View>

      {access.showReaderNotice ? (
        <View style={[styles.notice, { backgroundColor: theme.surface, borderColor: theme.line }]}>
          <Text style={[{ color: theme.text, fontWeight: "700" }, align]}>{t("readerNoticeTitle")}</Text>
          <Text style={[{ color: theme.muted, marginTop: 6, lineHeight: 20 }, align]}>{t("readerNotice")}</Text>
          {!session ? (
            <Pressable onPress={() => router.push("/(tabs)/account")} style={{ marginTop: 10 }} accessibilityRole="button">
              <Text style={[{ color: theme.accent, fontWeight: "700" }, align]}>{t("signInToSee")}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {description ? (
        <View style={{ marginTop: 22 }}>
          <Text style={[styles.section, { color: theme.text }, align]}>{t("aboutBook")}</Text>
          <Text style={[{ color: theme.text, lineHeight: hasArabic(description) ? 30 : 23, marginTop: 8, fontSize: 15 }, hasArabic(description) && styles.arabicBody, align]}>
            {description}
          </Text>
        </View>
      ) : null}

      {book.chapters?.length ? (
        <View style={{ marginTop: 22 }}>
          <Text style={[styles.section, { color: theme.text }, align]}>{t("contents")}</Text>
          {book.chapters.map((c) => (
            <Text key={c.id} style={[{ color: theme.muted, marginTop: 6 }, align]}>
              {language === "ar" && c.titleAr ? c.titleAr : c.title}
            </Text>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { gap: 16 },
  title: { fontSize: 22, fontWeight: "700" },
  arabicTitle: { fontFamily: "ScheherazadeNew_700Bold", fontSize: 24, lineHeight: 40 },
  arabicBody: { fontFamily: "ScheherazadeNew_400Regular", fontSize: 18 },
  rtl: { textAlign: "right", writingDirection: "rtl" },
  section: { fontSize: 17, fontWeight: "700" },
  button: { borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  buttonText: { fontSize: 16, fontWeight: "700" },
  notice: { marginTop: 18, padding: 14, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
});
