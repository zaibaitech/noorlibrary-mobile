import React, { useEffect, useState } from "react";
import { Pressable, Share, StyleSheet, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Button, ListRow, Sheet } from "../components/ui";
import type { StringKey } from "../i18n/strings";
import type { ReaderPalette } from "../lib/readerSettings";
import { ShareQuote, type Quote } from "../share/ShareCard";
import { useSettings } from "../state/AppProviders";
import { HIGHLIGHT_COLORS, type Highlight, type HighlightColor } from "../storage/localStore";
import { rowDir } from "../theme/layout";
import { textStyle, type } from "../theme/type";
import { HIGHLIGHT_FILL } from "./types";

const COLOR_NAME: Record<HighlightColor, StringKey> = { gold: "colorGold", green: "colorGreen", blue: "colorBlue", rose: "colorRose" };

/** What you can do with a passage: highlight, note, bookmark, share with its source. */
export function PassageSheet({ text, shareText, quote, source, highlight, bookmarked, palette, onClose, onHighlight, onRemoveHighlight, onBookmark }: {
  /** Null while closed. */
  text: string | null;
  /** Everything in the passage, translation included. */
  shareText: string;
  /** What a quote card can show; null when the passage has no text of its own, such as a table. */
  quote: Quote | null;
  source: string;
  highlight?: Highlight;
  bookmarked: boolean;
  palette: ReaderPalette;
  onClose: () => void;
  onHighlight: (color: HighlightColor, note: string | undefined) => void;
  onRemoveHighlight: () => void;
  onBookmark: () => void;
}) {
  const { t, isRTL } = useSettings();
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false);
  const [quoting, setQuoting] = useState(false);
  useEffect(() => {
    setNote(highlight?.note ?? "");
    setEditing(false);
    setQuoting(false);
    // Only when another passage is opened, not while its highlight changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  if (text === null) return null;
  const save = () => {
    onHighlight(highlight?.color ?? "gold", note.trim() || undefined);
    onClose();
  };
  if (quoting && quote) {
    return (
      <Sheet visible onClose={onClose} colors={palette} title={t("shareQuote")}>
        <ShareQuote quote={quote} palette={palette} />
      </Sheet>
    );
  }
  return (
    <Sheet visible onClose={onClose} colors={palette} footer={editing ? <Button label={t("saveNote")} onPress={save} /> : undefined}>
      <Text style={[textStyle("body", text), { color: palette.secondary, marginTop: 8 }]} numberOfLines={editing ? 2 : 3}>
        {text.replace(/\*/g, "")}
      </Text>
      {editing ? (
        <TextInput
          value={note}
          onChangeText={setNote}
          autoFocus
          multiline
          maxLength={10000}
          placeholder={t("notePlaceholder")}
          placeholderTextColor={palette.muted}
          accessibilityLabel={t("note")}
          style={[styles.input, { color: palette.text, borderColor: palette.line, backgroundColor: palette.background, textAlign: isRTL ? "right" : "left" }]}
        />
      ) : (
        <>
          <View style={[styles.colors, { flexDirection: rowDir(isRTL) }]}>
            {HIGHLIGHT_COLORS.map((color) => {
              const active = highlight?.color === color;
              return (
                <Pressable
                  key={color}
                  accessibilityRole="button"
                  accessibilityLabel={`${t("highlight")}: ${t(COLOR_NAME[color])}`}
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    if (active) onRemoveHighlight();
                    else onHighlight(color, highlight?.note);
                    onClose();
                  }}
                  style={[styles.color, { backgroundColor: HIGHLIGHT_FILL[color].replace(/[\d.]+\)$/, "0.75)"), borderColor: active ? palette.text : "transparent" }]}
                >
                  {active ? <Ionicons name="checkmark" size={22} color={palette.text} /> : null}
                </Pressable>
              );
            })}
          </View>
          {highlight?.note ? <Text style={[type.body, { color: palette.text, marginBottom: 6, textAlign: isRTL ? "right" : "left" }]}>{highlight.note}</Text> : null}
          <ListRow color={palette.text} icon="create-outline" label={highlight?.note ? t("editNote") : t("addNote")} onPress={() => setEditing(true)} />
          <ListRow
            color={palette.text}
            icon={bookmarked ? "bookmark" : "bookmark-outline"}
            label={bookmarked ? t("removeBookmark") : t("bookmark")}
            onPress={() => {
              onBookmark();
              onClose();
            }}
          />
          {quote ? <ListRow color={palette.text} icon="image-outline" label={t("shareQuote")} onPress={() => setQuoting(true)} /> : null}
          <ListRow color={palette.text} icon="share-outline" label={t("sharePassage")} onPress={() => void Share.share({ message: `${shareText}\n\n— ${source}` }).catch(() => {})} />
          {highlight ? (
            <ListRow
              color={palette.text}
              icon="trash-outline"
              label={t("removeHighlight")}
              onPress={() => {
                onRemoveHighlight();
                onClose();
              }}
            />
          ) : null}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  colors: { justifyContent: "space-around", marginVertical: 18 },
  color: { width: 52, height: 52, borderRadius: 26, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  input: { minHeight: 120, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 16, lineHeight: 23, textAlignVertical: "top", marginTop: 14 },
});
