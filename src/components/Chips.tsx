import React, { useRef } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useAppTheme } from "../theme/useAppTheme";
import { useSettings } from "../state/AppProviders";
import { GUTTER, rowDir } from "../theme/layout";

export function ChipRow<T extends string>({ options, value, onChange, inset = GUTTER }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; inset?: number }) {
  const theme = useAppTheme();
  const { isRTL } = useSettings();
  const scroll = useRef<ScrollView>(null);
  return (
    <ScrollView
      ref={scroll}
      horizontal
      // The first chip is at the right-hand end in Arabic.
      onContentSizeChange={isRTL ? () => scroll.current?.scrollToEnd({ animated: false }) : undefined}
      showsHorizontalScrollIndicator={false}
      // Never let the vertical list below squeeze this row (Android clipped the chips to half height).
      style={styles.scroll}
      contentContainerStyle={[styles.row, { paddingHorizontal: inset, flexDirection: rowDir(isRTL), flexGrow: 1 }]}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            hitSlop={{ top: 5, bottom: 5 }}
            style={[styles.chip, { borderColor: active ? theme.accent : theme.line, backgroundColor: active ? theme.accent : theme.surface }]}
          >
            <Text numberOfLines={1} style={[styles.chipText, { color: active ? theme.accentText : theme.text }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Two to four equal options in one bar. */
export function Segmented<T extends string>({ options, value, onChange, colors }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; colors?: { track: string; thumb: string; text: string; activeText: string } }) {
  const theme = useAppTheme();
  const { isRTL } = useSettings();
  const c = colors ?? { track: theme.sunken, thumb: theme.accent, text: theme.text, activeText: theme.accentText };
  return (
    <View style={[styles.segment, { backgroundColor: c.track, flexDirection: rowDir(isRTL) }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            hitSlop={{ top: 4, bottom: 4 }}
            style={[styles.segmentItem, { backgroundColor: active ? c.thumb : "transparent" }]}
          >
            <Text style={{ color: active ? c.activeText : c.text, fontSize: 14, fontWeight: "600", textAlign: "center" }} numberOfLines={1} adjustsFontSizeToFit>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 0 },
  row: { gap: 8, paddingVertical: 6, alignItems: "center" },
  chip: { minHeight: 40, borderWidth: 1, borderRadius: 20, paddingHorizontal: 16, alignItems: "center", justifyContent: "center" },
  chipText: { fontSize: 14, lineHeight: 20, fontWeight: "600", includeFontPadding: false },
  segment: { borderRadius: 14, padding: 4 },
  segmentItem: { flex: 1, minHeight: 42, borderRadius: 11, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
});
