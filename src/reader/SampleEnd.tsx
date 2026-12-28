import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import type { CatalogBook } from "../api/types";
import { displayAuthor, displayTitle } from "../components/BookCard";
import { BookCover } from "../components/BookCover";
import { Button } from "../components/ui";
import type { StringKey } from "../i18n/strings";
import type { ReaderPalette } from "../lib/readerSettings";
import { useAuth, useSettings } from "../state/AppProviders";
import { radius, rowDir, TOUCH } from "../theme/layout";
import { textStyle, type } from "../theme/type";

export type UnlockResult = "unlocked" | "locked" | "signed-out" | "unreachable";
const MESSAGE: Record<Exclude<UnlockResult, "unlocked">, StringKey> = { locked: "stillLocked", "signed-out": "sessionExpired", unreachable: "libraryUnreachable" };

/** After the last page of a free sample. The website is named in plain text: the app never links to a purchase. */
export function SampleEnd({ book, palette, onUnlock }: { book: CatalogBook; palette: ReaderPalette; /** Ask again whether the book is on the account, and open all of it if so. */ onUnlock: () => Promise<UnlockResult> }) {
  const { t, language, isRTL } = useSettings();
  const { account } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<UnlockResult | null>(null);
  const arabic = language === "ar";
  const title = displayTitle(book, arabic);
  const author = displayAuthor(book, arabic);
  const colors = { bg: palette.accent, fg: palette.accentText };
  const signIn = !account || result === "signed-out";

  const refresh = async () => {
    setBusy(true);
    setResult(null);
    const outcome = await onUnlock();
    setBusy(false);
    setResult(outcome);
  };

  return (
    <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.line }]}>
      <Text style={[textStyle("title", t("endOfSample"), "center"), { color: palette.text }]} accessibilityRole="header">
        {t("endOfSample")}
      </Text>
      <View style={[styles.book, { flexDirection: rowDir(isRTL) }]}>
        <BookCover book={book} width={72} preferArabic={arabic} />
        <View style={{ flex: 1 }}>
          <Text style={[textStyle("heading", title, undefined, isRTL), { color: palette.text }]} numberOfLines={3}>
            {title}
          </Text>
          <Text style={[textStyle("caption", author, undefined, isRTL), { color: palette.muted, marginTop: 4 }]} numberOfLines={2}>
            {author}
          </Text>
        </View>
      </View>
      {(["sampleStep1", "sampleStep2"] as const).map((step, i) => (
        <View key={step} style={[styles.step, { flexDirection: rowDir(isRTL) }]}>
          <View style={[styles.number, { borderColor: palette.accent }]}>
            <Text allowFontScaling={false} style={[type.label, { color: palette.accent }]}>
              {i + 1}
            </Text>
          </View>
          <Text style={[type.body, { flex: 1, color: palette.text, textAlign: isRTL ? "right" : "left", writingDirection: isRTL ? "rtl" : "ltr" }]}>
            {t(step)
              .split("**")
              .map((part, k) => (k % 2 ? <Text key={k} style={{ fontWeight: "700" }}>{part}</Text> : part))}
          </Text>
        </View>
      ))}
      {result && result !== "unlocked" ? (
        <Text style={[type.caption, styles.message, { color: palette.secondary }]} accessibilityLiveRegion="polite">
          {t(MESSAGE[result])}
        </Text>
      ) : null}
      {signIn ? (
        <Button label={t("signInOrCreate")} onPress={() => router.push({ pathname: "/account", params: { book: book.id } })} colors={colors} style={{ marginTop: 18 }} />
      ) : (
        <Button label={t("refreshLibrary")} icon="refresh" busy={busy} onPress={() => void refresh()} colors={colors} style={{ marginTop: 18 }} />
      )}
      <Pressable onPress={() => router.dismissTo({ pathname: "/book/[id]", params: { id: book.id } })} accessibilityRole="button" style={({ pressed }) => [styles.back, { opacity: pressed ? 0.6 : 1 }]}>
        <Text style={[type.label, { color: palette.muted }]}>{t("backToDetails")}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: "100%", maxWidth: 460, alignSelf: "center", padding: 22, paddingBottom: 8, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  book: { alignItems: "center", gap: 16, marginTop: 20, marginBottom: 6 },
  step: { gap: 12, marginTop: 14 },
  number: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  message: { textAlign: "center", marginTop: 16 },
  back: { minHeight: TOUCH, alignItems: "center", justifyContent: "center" },
});
