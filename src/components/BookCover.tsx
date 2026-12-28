import React, { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import type { CatalogBook } from "../api/types";
import { coverTone } from "../theme/colors";
import { fonts } from "../theme/type";
import { hasArabic } from "../lib/search";

type CoverBook = Pick<CatalogBook, "title" | "titleAr" | "coverUrl" | "author"> & { authorAr?: string; coverUrlAr?: string };

/**
 * A 2:3 book cover. The typographic cover is always drawn first and the artwork fades in over it, so a shelf is
 * never blank: not while loading, not offline, not when an image is missing. Artwork is cached on disk.
 */
export function BookCover({ book, width = 110, preferArabic = false, flat }: { book: CoverBook; width?: number; preferArabic?: boolean; /** Without the shadow. */ flat?: boolean }) {
  const [loaded, setLoaded] = useState<string | null>(null);
  const cover = (preferArabic && book.coverUrlAr) || book.coverUrl;
  const height = Math.round(width * 1.5);
  const title = preferArabic && book.titleAr ? book.titleAr : book.title;
  const author = preferArabic && book.authorAr ? book.authorAr : book.author;
  const arabic = hasArabic(title);
  const size = Math.max(8, width * (arabic ? 0.135 : title.length > 40 ? 0.092 : 0.11));
  const corner = Math.max(3, Math.round(width * 0.035));

  return (
    <View style={[flat ? null : styles.shadow, { width, height, borderRadius: corner, backgroundColor: coverTone(book.title) }]}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: corner, overflow: "hidden" }]}>
        {loaded === cover && loaded ? null : (
          <View style={[styles.cloth, { padding: width * 0.06 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={[styles.frame, { padding: width * 0.05 }]}>
              <View style={styles.clothTitle}>
                <Text
                  allowFontScaling={false}
                  numberOfLines={5}
                  style={{ color: "#f6ead0", textAlign: "center", fontFamily: arabic ? fonts.arabicBold : fonts.serifBold, fontSize: size, lineHeight: size * (arabic ? 1.6 : 1.28) }}
                >
                  {title}
                </Text>
              </View>
              <View style={[styles.star, { width: width * 0.05, height: width * 0.05 }]} />
              <Text
                allowFontScaling={false}
                numberOfLines={2}
                style={{ color: "#dfc389", textAlign: "center", fontFamily: hasArabic(author) ? fonts.arabic : fonts.serif, fontSize: Math.max(7, width * 0.07), lineHeight: Math.max(10, width * (hasArabic(author) ? 0.12 : 0.095)) }}
              >
                {author}
              </Text>
            </View>
          </View>
        )}
        {cover ? (
          <Image
            source={cover}
            recyclingKey={cover}
            cachePolicy="memory-disk"
            transition={180}
            contentFit="cover"
            style={StyleSheet.absoluteFill}
            onLoad={() => setLoaded(cover ?? null)}
            accessible={false}
          />
        ) : null}
        {/* The crease beside the spine. */}
        <View style={[styles.spine, { left: width * 0.035, width: Math.max(1, width * 0.012) }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    ...Platform.select({
      android: { elevation: 5 },
      default: { shadowColor: "#1a1408", shadowOpacity: 0.24, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
    }),
  },
  cloth: { flex: 1 },
  frame: { flex: 1, borderWidth: 1, borderColor: "rgba(223,195,137,0.55)", alignItems: "center" },
  clothTitle: { flex: 1, justifyContent: "center" },
  star: { backgroundColor: "#dfc389", transform: [{ rotate: "45deg" }], marginVertical: 6 },
  spine: { position: "absolute", top: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.16)" },
});
