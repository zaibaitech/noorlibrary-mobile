import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { ARABIC_SIZE, TRANSLATION_SIZE, PALETTES, type ReaderSettings, type ReaderTheme } from "../lib/readerSettings";
import { useSettings } from "../state/AppProviders";
import { rowDir } from "../theme/layout";
import { fonts, type } from "../theme/type";
import { Segmented } from "./Chips";

type Colors = { text: string; muted: string; line: string; accent: string; accentText: string; background: string };

type Props = {
  settings: ReaderSettings;
  onChange: (next: ReaderSettings) => void;
  palette: Colors;
  /** Hide the display-mode row for books without a translation. */
  showMode?: boolean;
  showVowels?: boolean;
  showArabicSize?: boolean;
  /** The book on screen is Arabic, so unjustified text is flush right. */
  arabicBook?: boolean;
};

export function ReaderSettingsControls({ settings, onChange, palette, showMode = true, showVowels = true, showArabicSize = true, arabicBook = false }: Props) {
  const { t, isRTL } = useSettings();
  const set = <K extends keyof ReaderSettings>(key: K, value: ReaderSettings[K]) => onChange({ ...settings, [key]: value });
  const segment = { track: palette.line, thumb: palette.accent, text: palette.text, activeText: palette.accentText };

  return (
    <View>
      <Row label={t("theme")} palette={palette}>
        <View style={[styles.themes, { flexDirection: rowDir(isRTL) }]}>
          {(["light", "sepia", "dark", "system"] as ReaderTheme[]).map((value) => {
            const label = { light: t("themeLight"), sepia: t("themeSepia"), dark: t("themeDark"), system: t("themeSystem") }[value];
            const active = settings.theme === value;
            const page = value === "system" ? PALETTES.light : PALETTES[value];
            return (
              <Pressable key={value} onPress={() => set("theme", value)} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: active }} style={styles.theme}>
                <View style={[styles.swatch, { backgroundColor: page.background, borderColor: active ? palette.accent : palette.line, borderWidth: active ? 3 : 1 }]}>
                  {value === "system" ? <View style={[styles.half, { backgroundColor: PALETTES.dark.background }]} /> : null}
                  <Text style={{ color: value === "system" ? "#8a8375" : page.text, fontFamily: fonts.serifBold, fontSize: 18 }}>Aa</Text>
                </View>
                <Text style={{ color: active ? palette.accent : palette.muted, fontSize: 13, fontWeight: active ? "700" : "500" }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Row>
      <Row label={t("layout")} palette={palette}>
        <Segmented colors={segment} value={settings.layout} onChange={(v) => set("layout", v)} options={[{ value: "pages", label: t("layoutPages") }, { value: "scroll", label: t("layoutScroll") }]} />
      </Row>
      {showArabicSize ? <Stepper label={t("arabicSize")} value={settings.arabicSize} range={ARABIC_SIZE} palette={palette} onValue={(v) => set("arabicSize", v)} /> : null}
      <Stepper label={showArabicSize ? t("translationSize") : t("textSize")} value={settings.translationSize} range={TRANSLATION_SIZE} palette={palette} onValue={(v) => set("translationSize", v)} />
      <Row label={t("lineSpacing")} palette={palette}>
        <Segmented
          colors={segment}
          value={settings.lineSpacing}
          onChange={(v) => set("lineSpacing", v)}
          options={[
            { value: "compact", label: t("spacingCompact") },
            { value: "normal", label: t("spacingNormal") },
            { value: "relaxed", label: t("spacingRelaxed") },
          ]}
        />
      </Row>
      <Row label={t("alignment")} palette={palette}>
        <Segmented
          colors={segment}
          value={settings.alignment}
          onChange={(v) => set("alignment", v)}
          options={[
            { value: "justify", label: t("alignJustified") },
            { value: "start", label: arabicBook ? t("alignRight") : t("alignLeft") },
          ]}
        />
      </Row>
      {showMode ? (
        <Row label={t("displayMode")} palette={palette}>
          <Segmented
            colors={segment}
            value={settings.mode}
            onChange={(v) => set("mode", v)}
            options={[
              { value: "both", label: t("modeBoth") },
              { value: "arabic", label: t("modeArabic") },
              { value: "english", label: t("modeEnglish") },
            ]}
          />
        </Row>
      ) : null}
      {showVowels ? (
        <Row label={t("vowels")} palette={palette}>
          <Segmented colors={segment} value={settings.vowels ? "on" : "off"} onChange={(v) => set("vowels", v === "on")} options={[{ value: "on", label: t("on") }, { value: "off", label: t("off") }]} />
        </Row>
      ) : null}
    </View>
  );
}

function Row({ label, palette, children }: { label: string; palette: Colors; children: React.ReactNode }) {
  const { isRTL } = useSettings();
  return (
    <View style={{ marginTop: 18 }}>
      <Text style={[type.label, { color: palette.text, marginBottom: 8, textAlign: isRTL ? "right" : "left" }]}>{label}</Text>
      {children}
    </View>
  );
}

function Stepper({ label, value, range, palette, onValue }: { label: string; value: number; range: { min: number; max: number; step: number }; palette: Colors; onValue: (v: number) => void }) {
  const { isRTL } = useSettings();
  const button = (icon: "remove" | "add", next: number) => {
    const disabled = next < range.min || next > range.max;
    return (
      <Pressable
        onPress={() => onValue(next)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label} ${icon === "add" ? "+" : "−"}`}
        accessibilityState={{ disabled }}
        style={[styles.step, { borderColor: palette.line, opacity: disabled ? 0.4 : 1 }]}
      >
        <Ionicons name={icon} size={22} color={palette.text} />
      </Pressable>
    );
  };
  return (
    <View style={[styles.stepper, { flexDirection: rowDir(isRTL) }]}>
      <Text style={[type.label, { color: palette.text, flex: 1, textAlign: isRTL ? "right" : "left" }]}>{label}</Text>
      {button("remove", value - range.step)}
      <Text style={{ color: palette.text, fontSize: 16, minWidth: 30, textAlign: "center", fontVariant: ["tabular-nums"] }}>{value}</Text>
      {button("add", value + range.step)}
    </View>
  );
}

const styles = StyleSheet.create({
  themes: { justifyContent: "space-between", gap: 10 },
  theme: { flex: 1, alignItems: "center", gap: 6 },
  swatch: { width: "100%", height: 52, borderRadius: 14, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  half: { position: "absolute", top: 0, bottom: 0, right: 0, width: "50%" },
  stepper: { alignItems: "center", gap: 10, marginTop: 18 },
  step: { width: 52, height: 48, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
