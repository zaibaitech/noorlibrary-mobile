import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  ARABIC_SIZE,
  TRANSLATION_SIZE,
  type DisplayMode,
  type LineSpacing,
  type ReaderSettings,
  type ReaderTheme,
} from "../lib/readerSettings";
import { useSettings } from "../state/AppProviders";

type Props = {
  settings: ReaderSettings;
  onChange: (next: ReaderSettings) => void;
  textColor: string;
  mutedColor: string;
  accent: string;
  line: string;
  surface: string;
  /** Hide the display-mode row for books without a translation. */
  showMode?: boolean;
  showVowels?: boolean;
};

export function ReaderSettingsControls({ settings, onChange, textColor, mutedColor, accent, line, surface, showMode = true, showVowels = true }: Props) {
  const { t, isRTL } = useSettings();
  const set = <K extends keyof ReaderSettings>(key: K, value: ReaderSettings[K]) => onChange({ ...settings, [key]: value });

  const Segment = <T extends string>({ value, options, onSelect }: { value: T; options: { value: T; label: string }[]; onSelect: (v: T) => void }) => (
    <View style={[styles.segment, { borderColor: line, flexDirection: isRTL ? "row-reverse" : "row" }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onSelect(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.segmentItem, { backgroundColor: active ? accent : surface }]}
          >
            <Text style={{ color: active ? "#ffffff" : textColor, fontSize: 13, fontWeight: active ? "700" : "500" }} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  const Stepper = ({ label, value, min, max, step, onValue }: { label: string; value: number; min: number; max: number; step: number; onValue: (v: number) => void }) => (
    <View style={[styles.rowBetween, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
      <Text style={{ color: textColor, fontSize: 15 }}>{label}</Text>
      <View style={[styles.stepper, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <Pressable
          onPress={() => onValue(Math.max(min, value - step))}
          disabled={value <= min}
          accessibilityRole="button"
          accessibilityLabel={label + " −"}
          style={[styles.stepBtn, { borderColor: line, opacity: value <= min ? 0.4 : 1 }]}
        >
          <Text style={{ color: textColor, fontSize: 16 }}>A−</Text>
        </Pressable>
        <Text style={{ color: mutedColor, minWidth: 30, textAlign: "center" }}>{value}</Text>
        <Pressable
          onPress={() => onValue(Math.min(max, value + step))}
          disabled={value >= max}
          accessibilityRole="button"
          accessibilityLabel={label + " +"}
          style={[styles.stepBtn, { borderColor: line, opacity: value >= max ? 0.4 : 1 }]}
        >
          <Text style={{ color: textColor, fontSize: 20 }}>A+</Text>
        </Pressable>
      </View>
    </View>
  );

  const label = (text: string) => <Text style={[styles.label, { color: mutedColor }, isRTL && styles.rtl]}>{text}</Text>;

  return (
    <View style={{ gap: 6 }}>
      {label(t("theme"))}
      <Segment<ReaderTheme>
        value={settings.theme}
        onSelect={(v) => set("theme", v)}
        options={[
          { value: "light", label: t("themeLight") },
          { value: "sepia", label: t("themeSepia") },
          { value: "dark", label: t("themeDark") },
          { value: "system", label: t("themeSystem") },
        ]}
      />
      <Stepper label={t("arabicSize")} value={settings.arabicSize} min={ARABIC_SIZE.min} max={ARABIC_SIZE.max} step={ARABIC_SIZE.step} onValue={(v) => set("arabicSize", v)} />
      <Stepper
        label={t("translationSize")}
        value={settings.translationSize}
        min={TRANSLATION_SIZE.min}
        max={TRANSLATION_SIZE.max}
        step={TRANSLATION_SIZE.step}
        onValue={(v) => set("translationSize", v)}
      />
      {showVowels ? (
        <>
          {label(t("vowels"))}
          <Segment<"on" | "off">
            value={settings.vowels ? "on" : "off"}
            onSelect={(v) => set("vowels", v === "on")}
            options={[
              { value: "on", label: t("on") },
              { value: "off", label: t("off") },
            ]}
          />
        </>
      ) : null}
      {showMode ? (
        <>
          {label(t("displayMode"))}
          <Segment<DisplayMode>
            value={settings.mode}
            onSelect={(v) => set("mode", v)}
            options={[
              { value: "both", label: t("modeBoth") },
              { value: "arabic", label: t("modeArabic") },
              { value: "english", label: t("modeEnglish") },
            ]}
          />
        </>
      ) : null}
      {label(t("lineSpacing"))}
      <Segment<LineSpacing>
        value={settings.lineSpacing}
        onSelect={(v) => set("lineSpacing", v)}
        options={[
          { value: "compact", label: t("spacingCompact") },
          { value: "normal", label: t("spacingNormal") },
          { value: "relaxed", label: t("spacingRelaxed") },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", marginTop: 10 },
  rtl: { textAlign: "right", writingDirection: "rtl" },
  segment: { borderWidth: 1, borderRadius: 10, overflow: "hidden" },
  segmentItem: { flex: 1, paddingVertical: 9, alignItems: "center", paddingHorizontal: 4 },
  rowBetween: { alignItems: "center", justifyContent: "space-between", marginTop: 10 },
  stepper: { alignItems: "center", gap: 8 },
  stepBtn: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 4, minWidth: 48, alignItems: "center" },
});
