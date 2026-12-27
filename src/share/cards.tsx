import React, { useEffect, useState } from "react";
import { Image, PixelRatio, Platform, StyleSheet, Text, View } from "react-native";
import { Image as CachedImage } from "expo-image";
import type { CatalogBook } from "../api/types";
import { displayAuthor, displayTitle } from "../components/BookCard";
import { BookCover } from "../components/BookCover";
import { cardStrings } from "../i18n/strings";
import { mainlyArabic } from "../lib/readerModel";
import { CARD_SIZE, length, posterTagline, type CardFormat } from "../lib/sharing";
import { brand } from "../theme/colors";
import { fonts } from "../theme/type";

/*
 * The pictures people post. Sizes are in pixels of the finished image, so a card looks the same from every phone.
 * React Native's own Image is used, not expo-image: Android cannot capture expo-image's hardware bitmaps.
 */
export const px = (n: number) => n / PixelRatio.get();

const COVER_WAIT_MS = 6000;

/** The cover as a file on the device, fetched if need be. `uri` is null when there is none to be had. */
export function useCoverFile(book: CatalogBook, arabic: boolean): { uri: string | null; pending: boolean } {
  const url = (arabic && book.coverUrlAr) || book.coverUrl;
  const [found, setFound] = useState<{ url: string; uri: string | null } | null>(null);
  useEffect(() => {
    if (!url) return;
    let active = true;
    const done = (uri: string | null) => active && setFound((f) => (f?.url === url && f.uri ? f : { url, uri }));
    const timer = setTimeout(() => done(null), COVER_WAIT_MS);
    void coverFile(url)
      .catch(() => null)
      .then((uri) => {
        clearTimeout(timer);
        done(uri);
      });
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [url]);
  if (!url) return { uri: null, pending: false };
  return found?.url === url ? { uri: found.uri, pending: false } : { uri: null, pending: true };
}

async function coverFile(url: string): Promise<string | null> {
  if (Platform.OS === "web") return url;
  let path = await CachedImage.getCachePathAsync(url);
  if (!path && (await CachedImage.prefetch(url, "disk"))) path = await CachedImage.getCachePathAsync(url);
  return path ? (path.startsWith("file:") ? path : `file://${path}`) : null;
}

type CardProps = { book: CatalogBook; arabic: boolean; format: CardFormat; /** Everything is drawn; the card can be captured. */ onReady: () => void };

function Frame({ format, arabic, children }: { format: CardFormat; arabic: boolean; children: React.ReactNode }) {
  const { width, height } = CARD_SIZE[format];
  const story = format === "story";
  return (
    <View style={{ width: px(width), height: px(height), backgroundColor: brand.paper }}>
      {/* Status viewers cover the top and bottom edges of a story, so its content keeps clear of both. */}
      <View style={[styles.page, { paddingTop: px(story ? 150 : 44), paddingBottom: px(story ? 40 : 30) }]}>
        <View style={[styles.frame, { top: px(story ? 60 : 28), left: px(story ? 48 : 28), right: px(story ? 48 : 28), bottom: px(story ? 48 : 28) }]} />
        {children}
      </View>
      <View style={[styles.band, { height: px(story ? 260 : 140), paddingBottom: px(story ? 60 : 0), flexDirection: arabic ? "row-reverse" : "row" }]}>
        <Image source={require("../../assets/images/icon.png")} fadeDuration={0} style={{ width: px(story ? 104 : 84), height: px(story ? 104 : 84), borderRadius: px(22), borderWidth: px(2), borderColor: "rgba(223,195,137,0.55)" }} />
        <Text allowFontScaling={false} numberOfLines={1} style={[face(arabic, true), { color: brand.paper, fontSize: px(arabic ? 40 : 34), lineHeight: px(arabic ? 64 : 48) }]}>
          {cardStrings(arabic).readOn}
          <Text style={{ color: "#dfc389", fontFamily: fonts.serif, fontSize: px(34) }}>{" · noorlibrary.app"}</Text>
        </Text>
      </View>
    </View>
  );
}

const face = (arabic: boolean, bold = false) =>
  ({ fontFamily: arabic ? (bold ? fonts.arabicBold : fonts.arabic) : bold ? fonts.serifBold : fonts.serif, writingDirection: arabic ? "rtl" : "ltr", textAlign: "center", includeFontPadding: false }) as const;

/** One centred line or paragraph, in the face and direction of its own script. */
function Line({ text, size, color, bold, lines, top = 0 }: { text: string; size: number; color: string; bold?: boolean; lines: number; top?: number }) {
  const arabic = mainlyArabic(text);
  const shown = arabic ? size * 1.14 : size;
  return (
    <Text allowFontScaling={false} numberOfLines={lines} style={[face(arabic, bold), { color, fontSize: px(shown), lineHeight: px(shown * (arabic ? 1.5 : 1.28)), marginTop: px(top) }]}>
      {text}
    </Text>
  );
}

/** The cover under a soft shadow, with the typographic one beneath in case the artwork is missing or damaged. */
function PosterCover({ book, arabic, width, cover, onReady }: { book: CatalogBook; arabic: boolean; width: number; cover: { uri: string | null; pending: boolean }; onReady: () => void }) {
  const [failed, setFailed] = useState(false);
  const waiting = cover.pending || (!!cover.uri && !failed);
  useEffect(() => {
    if (!waiting) onReady();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting]);
  const corner = px(width * 0.03);
  return (
    <View style={{ width: px(width), height: px(width * 1.5), borderRadius: corner, backgroundColor: brand.green, boxShadow: `0px ${px(30)}px ${px(64)}px rgba(40,30,10,0.34), 0px ${px(6)}px ${px(14)}px rgba(40,30,10,0.22)` }}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: corner, overflow: "hidden" }]}>
        <BookCover book={{ ...book, coverUrl: undefined, coverUrlAr: undefined }} width={px(width)} preferArabic={arabic} flat />
        {cover.uri && !failed ? <Image source={{ uri: cover.uri }} resizeMode="cover" fadeDuration={0} style={StyleSheet.absoluteFill} onLoad={onReady} onError={() => setFailed(true)} /> : null}
      </View>
    </View>
  );
}

export function BookPoster({ book, arabic, format, cover, onReady }: CardProps & { cover: { uri: string | null; pending: boolean } }) {
  const story = format === "story";
  const title = displayTitle(book, arabic);
  const long = title.length > 48;
  return (
    <Frame format={format} arabic={arabic}>
      <PosterCover book={book} arabic={arabic} cover={cover} width={story ? 560 : 320} onReady={onReady} />
      <View style={[styles.badge, { marginTop: px(story ? 76 : 34), paddingHorizontal: px(30), paddingVertical: px(story ? 11 : 6) }]}>
        <Line text={posterTagline(book, arabic)} size={story ? 32 : 26} color="#7c5d26" bold lines={1} />
      </View>
      <Line text={title} size={story ? (long ? 56 : 70) : long ? 38 : 48} color={brand.ink} bold lines={story ? 4 : 2} top={story ? 30 : 16} />
      <Line text={displayAuthor(book, arabic)} size={story ? 42 : 32} color={brand.muted} lines={1} top={story ? 20 : 8} />
    </Frame>
  );
}

export function QuoteCard({ quote, book, arabic, format, onReady }: CardProps & { quote: string }) {
  const story = format === "story";
  const room = { width: 1080 - 2 * (story ? 120 : 100), height: story ? 940 : 470 };
  const count = length(quote);
  const factor = arabic ? 1.8 : 1.45;
  // A first guess from the length; onLayout below has the last word.
  const [size, setSize] = useState(() => Math.max(26, Math.min(story ? 76 : 62, Math.sqrt((room.width * room.height) / (count * (arabic ? 0.4 : 0.52) * factor * 1.12)))));
  const title = displayTitle(book, arabic);
  return (
    <Frame format={format} arabic={arabic}>
      <Text allowFontScaling={false} style={[face(false, true), { color: brand.gold, fontSize: px(story ? 200 : 130), lineHeight: px(story ? 200 : 130), height: px(story ? 130 : 78) }]}>
        {arabic ? "”" : "“"}
      </Text>
      <Text
        allowFontScaling={false}
        onLayout={(e) => (e.nativeEvent.layout.height > px(room.height) + 1 && size > 20 ? setSize(size * 0.94) : onReady())}
        style={[face(arabic), { width: px(room.width), color: brand.ink, fontSize: px(size), lineHeight: px(size * factor) }]}
      >
        {quote}
      </Text>
      <View style={{ width: px(90), height: px(3), backgroundColor: brand.gold, marginTop: px(story ? 56 : 28) }} />
      <Line text={title} size={story ? 42 : 34} color={brand.emerald} bold lines={2} top={story ? 40 : 18} />
      <Line text={displayAuthor(book, arabic)} size={story ? 36 : 29} color={brand.muted} lines={1} top={6} />
    </Frame>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: px(100) },
  frame: { position: "absolute", borderWidth: px(2), borderColor: "rgba(201,164,92,0.5)" },
  badge: { borderRadius: px(60), backgroundColor: brand.goldSoft },
  band: { alignItems: "center", justifyContent: "center", gap: px(26), backgroundColor: brand.green, borderTopWidth: px(5), borderColor: brand.gold },
});
