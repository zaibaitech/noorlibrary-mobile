import React from "react";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { useAppTheme } from "../theme/useAppTheme";
import { useSettings } from "../state/AppProviders";

export function ChipRow<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const theme = useAppTheme();
  const { isRTL } = useSettings();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      // Never let the vertical list below squeeze this row (Android clipped the chips to half height).
      style={styles.scroll}
      contentContainerStyle={[styles.row, isRTL && { flexDirection: "row-reverse" }]}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.chip, { borderColor: active ? theme.accent : theme.line, backgroundColor: active ? theme.accent : theme.surface }]}
          >
            <Text
              numberOfLines={1}
              style={[styles.chipText, { color: active ? theme.accentText : theme.text, fontWeight: active ? "700" : "500" }]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 0 },
  // Extra end padding so the last chip ("Downloaded") scrolls fully into view.
  row: { paddingLeft: 16, paddingRight: 28, gap: 8, paddingVertical: 6, alignItems: "center" },
  chip: {
    minHeight: 38,
    borderWidth: 1,
    borderRadius: 19,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: { fontSize: 13, lineHeight: 18, includeFontPadding: false, textAlignVertical: "center" },
});
