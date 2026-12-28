import React, { useRef, useState } from "react";
import { PixelRatio, Platform, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import * as Sharing from "expo-sharing";
import { captureRef } from "react-native-view-shot";
import type { CatalogBook, Edition } from "../api/types";
import { Segmented } from "../components/Chips";
import { Button, IconButton } from "../components/ui";
import type { ReaderPalette } from "../lib/readerSettings";
import { CARD_SIZE, quoteParts, type CardFormat } from "../lib/sharing";
import { useSettings } from "../state/AppProviders";
import { rowDir } from "../theme/layout";
import { type } from "../theme/type";
import { useAppTheme } from "../theme/useAppTheme";
import { BookPoster, px, QuoteCard, useCoverFile } from "./cards";

/** Preview of a card in the chosen shape, and the button that hands it to the phone's share sheet as a PNG. */
function CardPreview({ id, label, fileName, palette, children }: { /** Changes whenever the card looks different. */ id: string; label: string; fileName: string; palette?: ReaderPalette; children: (format: CardFormat, onReady: () => void) => React.ReactNode }) {
  const { t } = useSettings();
  const theme = useAppTheme();
  const window = useWindowDimensions();
  const card = useRef<View>(null);
  const [format, setFormat] = useState<CardFormat>("story");
  const [ready, setReady] = useState("");
  const [sharing, setSharing] = useState(false);
  const [failed, setFailed] = useState(false);
  const key = `${format}/${id}`;
  const size = CARD_SIZE[format];
  const height = Math.max(220, Math.min(440, window.height * 0.44));
  const scale = Math.min(height / px(size.height), Math.min(height, window.width - 80) / px(size.width));

  const share = async () => {
    setSharing(true);
    setFailed(false);
    try {
      // The library counts in pixels on Android and in points on iOS.
      const unit = Platform.OS === "ios" ? PixelRatio.get() : 1;
      const file = await captureRef(card, { format: "png", quality: 1, result: "tmpfile", fileName, width: size.width / unit, height: size.height / unit });
      await Sharing.shareAsync(/^(file|data|blob):/.test(file) ? file : `file://${file}`, { mimeType: "image/png", UTI: "public.png", dialogTitle: label });
    } catch {
      setFailed(true);
    }
    setSharing(false);
  };

  return (
    <>
      <Segmented
        value={format}
        onChange={setFormat}
        colors={palette ? { track: palette.line, thumb: palette.accent, text: palette.text, activeText: palette.accentText } : undefined}
        options={[
          { value: "story", label: t("formatStory") },
          { value: "square", label: t("formatSquare") },
        ]}
      />
      <View style={[styles.stage, { height }]}>
        <View style={[styles.preview, { width: px(size.width) * scale, height: px(size.height) * scale, borderColor: palette?.line ?? theme.line }]} accessible accessibilityRole="image" accessibilityLabel={label}>
          {/* Laid out at full size and only shown smaller, so the preview is exactly what is shared. */}
          <View style={[styles.full, { transform: [{ scale }] }]}>
            <View key={key} ref={card} collapsable={false}>
              {children(format, () => setReady(key))}
            </View>
          </View>
        </View>
      </View>
      {failed ? <Text style={[type.caption, { color: palette?.text ?? theme.danger, textAlign: "center", marginBottom: 8 }]} accessibilityLiveRegion="polite">{t("shareFailed")}</Text> : null}
      <Button label={label} icon="share-social" busy={sharing || ready !== key} onPress={() => void share()} colors={palette ? { bg: palette.accent, fg: palette.accentText } : undefined} />
    </>
  );
}

export function SharePoster({ book }: { book: CatalogBook }) {
  const { t, language } = useSettings();
  const arabic = language === "ar";
  const cover = useCoverFile(book, arabic);
  return (
    <CardPreview id={book.id} label={t("savePoster")} fileName="noor-library-poster-">
      {(format, onReady) => <BookPoster book={book} arabic={arabic} format={format} cover={cover} onReady={onReady} />}
    </CardPreview>
  );
}

export type Quote = { book: CatalogBook; versions: { edition: Edition; text: string }[]; preferred: Edition };

export function ShareQuote({ quote, palette }: { quote: Quote; palette: ReaderPalette }) {
  const { t, isRTL } = useSettings();
  const [edition, setEdition] = useState(quote.preferred);
  const [part, setPart] = useState(0);
  const version = quote.versions.find((v) => v.edition === edition) ?? quote.versions[0];
  const parts = quoteParts(version.text);
  const step = (by: number) => setPart((p) => Math.max(0, Math.min(parts.length - 1, p + by)));
  return (
    <>
      {quote.versions.length > 1 ? (
        <View style={{ marginBottom: 8 }}>
          <Segmented
            value={version.edition}
            onChange={(next) => {
              setEdition(next);
              setPart(0);
            }}
            colors={{ track: palette.line, thumb: palette.accent, text: palette.text, activeText: palette.accentText }}
            options={quote.versions.map((v) => ({ value: v.edition, label: t(v.edition === "ar" ? "langArabic" : "langEnglish") }))}
          />
        </View>
      ) : null}
      {parts.length > 1 ? (
        <View style={[styles.parts, { flexDirection: rowDir(isRTL) }]}>
          <IconButton icon={isRTL ? "chevron-forward" : "chevron-back"} label={t("previousPart")} color={part ? palette.text : palette.line} onPress={() => step(-1)} />
          <Text style={[type.label, { color: palette.text }]}>{t("quotePart", { n: part + 1, total: parts.length })}</Text>
          <IconButton icon={isRTL ? "chevron-back" : "chevron-forward"} label={t("nextPart")} color={part < parts.length - 1 ? palette.text : palette.line} onPress={() => step(1)} />
        </View>
      ) : null}
      <CardPreview id={`${version.edition}/${part}`} label={t("saveQuote")} fileName="noor-library-quote-" palette={palette}>
        {(format, onReady) => <QuoteCard quote={parts[part]} book={quote.book} arabic={version.edition === "ar"} format={format} onReady={onReady} />}
      </CardPreview>
    </>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: "center", justifyContent: "center", marginVertical: 14 },
  preview: { overflow: "hidden", borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
  full: { position: "absolute", top: 0, left: 0, transformOrigin: "top left" },
  parts: { alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 4 },
});
