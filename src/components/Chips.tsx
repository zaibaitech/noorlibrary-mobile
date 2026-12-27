import React from "react";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { useAppTheme } from "../theme/useAppTheme";
import { useSettings } from "../state/AppProviders";

export function ChipRow<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const theme = useAppTheme();
  const { isRTL } = useSettings();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.row, isRTL && { flexDirection: "row-reverse" }]}>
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
            <Text style={{ color: active ? theme.accentText : theme.text, fontSize: 13, fontWeight: active ? "700" : "500" }}>{option.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: 16, gap: 8, paddingVertical: 6 },
  chip: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
});
