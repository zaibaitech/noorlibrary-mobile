import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { CatalogBook } from "../api/types";
import { MALIKI_PATH } from "../lib/curation";
import { isFinished } from "../hooks/useReading";
import type { ReadingProgress } from "../storage/localStore";
import { useSettings } from "../state/AppProviders";
import { useAppTheme } from "../theme/useAppTheme";
import { rowDir } from "../theme/layout";
import { textStyle, type } from "../theme/type";
import { BookCover } from "./BookCover";
import { displayTitle, useOpenBook } from "./BookCard";

/** The Maliki sequence as numbered steps, with the reader's own progress on each. */
export function ReadingPath({ books, progress }: { books: CatalogBook[]; progress: Record<string, ReadingProgress> }) {
  const { t, language, isRTL } = useSettings();
  const theme = useAppTheme();
  const open = useOpenBook();
  const steps = MALIKI_PATH.flatMap((s) => {
    const book = books.find((b) => b.id === s.bookId && b.readable);
    return book ? [{ ...s, book }] : [];
  });
  if (!steps.length) return null;
  return (
    <View style={styles.wrap}>
      {steps.map(({ book, reason }, i) => {
        const place = progress[book.id];
        const done = isFinished(place);
        const title = displayTitle(book, language === "ar");
        const status = done ? t("finished") : place ? `${Math.round(place.percent)}% ${t("percentRead")}` : null;
        return (
          <Pressable
            key={book.id}
            onPress={() => open(book.id)}
            accessibilityRole="button"
            accessibilityLabel={`${t("stepOf", { n: i + 1, total: steps.length })}: ${title}. ${reason[language]}`}
            style={({ pressed }) => [styles.step, { flexDirection: rowDir(isRTL), opacity: pressed ? 0.75 : 1 }]}
          >
            <View style={styles.rail}>
              <View style={[styles.line, { backgroundColor: i === 0 ? "transparent" : theme.line }]} />
              <View style={[styles.dot, { borderColor: theme.gold, backgroundColor: done ? theme.gold : "transparent" }]}>
                {done ? <Ionicons name="checkmark" size={15} color={theme.background} /> : <Text style={{ color: theme.gold, fontWeight: "700", fontSize: 13 }}>{i + 1}</Text>}
              </View>
              <View style={[styles.line, { backgroundColor: i === steps.length - 1 ? "transparent" : theme.line }]} />
            </View>
            <BookCover book={book} width={64} preferArabic={language === "ar"} />
            <View style={{ flex: 1 }}>
              <Text style={[textStyle("bookTitle", title, undefined, isRTL), { color: theme.text }]} numberOfLines={2}>
                {title}
              </Text>
              <Text style={[textStyle("caption", reason[language], undefined, isRTL), { color: theme.muted, marginTop: 3 }]}>{reason[language]}</Text>
              {status ? <Text style={[type.caption, { color: theme.accent, fontWeight: "600", marginTop: 3, textAlign: isRTL ? "right" : "left" }]}>{status}</Text> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 20 },
  step: { alignItems: "center", gap: 14, paddingVertical: 0 },
  rail: { width: 28, alignItems: "center", height: 122 },
  line: { flex: 1, width: 2 },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, alignItems: "center", justifyContent: "center", marginVertical: 4 },
});
