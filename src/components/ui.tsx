import React from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, KeyboardAvoidingView, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSettings } from "../state/AppProviders";
import { useAppTheme } from "../theme/useAppTheme";
import { GUTTER, radius, rowDir, TOUCH } from "../theme/layout";
import { textStyle, type } from "../theme/type";

export type IconName = keyof typeof Ionicons.glyphMap;

/** Title bar shared by the four tabs, so the app speaks with one voice. */
export function ScreenHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: React.ReactNode }) {
  const { isRTL } = useSettings();
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 14, flexDirection: rowDir(isRTL) }]}>
      <View style={{ flex: 1 }}>
        <Text style={[textStyle("display", title), { color: theme.dark ? theme.text : theme.accent }]} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={[textStyle("caption", subtitle), { color: theme.muted }]}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

/** Back button (and optional actions) for screens pushed over the tabs. */
export function BackBar({ right, title }: { right?: React.ReactNode; title?: string }) {
  const { t, isRTL } = useSettings();
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.backBar, { paddingTop: insets.top + 4, flexDirection: rowDir(isRTL) }]}>
      <IconButton icon={isRTL ? "chevron-forward" : "chevron-back"} label={t("back")} onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      <Text style={[textStyle("heading", title, "center"), { color: theme.text, flex: 1 }]} numberOfLines={1} accessibilityRole="header">
        {title ?? ""}
      </Text>
      {right ?? <View style={{ width: TOUCH }} />}
    </View>
  );
}

export function IconButton({ icon, label, onPress, color, size = 24, selected, style }: { icon: IconName; label: string; onPress: () => void; color?: string; size?: number; selected?: boolean; style?: StyleProp<ViewStyle> }) {
  const theme = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      android_ripple={{ color: "rgba(128,128,128,0.2)", borderless: true, radius: 24 }}
      style={[styles.iconButton, style]}
    >
      <Ionicons name={icon} size={size} color={color ?? theme.text} />
    </Pressable>
  );
}

export function Button({ label, onPress, kind = "primary", icon, busy, disabled, style, colors }: { label: string; onPress?: () => void; kind?: "primary" | "outline" | "gold" | "danger"; icon?: IconName; busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; /** For the reader, which has its own page theme. */ colors?: { bg: string; fg: string } }) {
  const theme = useAppTheme();
  const { isRTL } = useSettings();
  const look = colors ? { ...colors, border: colors.bg } : {
    primary: { bg: theme.accent, fg: theme.accentText, border: theme.accent },
    outline: { bg: "transparent", fg: theme.accent, border: theme.line },
    gold: { bg: theme.heroGold, fg: "#1d2a20", border: theme.heroGold },
    danger: { bg: "transparent", fg: theme.danger, border: theme.danger },
  }[kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      style={({ pressed }) => [styles.button, { flexDirection: rowDir(isRTL), backgroundColor: look.bg, borderColor: look.border, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }, style]}
    >
      {busy ? <ActivityIndicator color={look.fg} /> : icon ? <Ionicons name={icon} size={18} color={look.fg} /> : null}
      <Text style={[type.label, { color: look.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function SearchField(props: TextInputProps & { onClear?: () => void; ref?: React.Ref<TextInput> }) {
  const { onClear, ...input } = props;
  const { t, isRTL } = useSettings();
  const theme = useAppTheme();
  return (
    <View style={[styles.search, { backgroundColor: theme.surface, borderColor: theme.line, flexDirection: rowDir(isRTL) }]}>
      <Ionicons name="search" size={20} color={theme.muted} />
      <TextInput
        placeholder={t("searchPlaceholder")}
        placeholderTextColor={theme.muted}
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel={t("search")}
        {...input}
        style={[styles.searchInput, { color: theme.text, textAlign: isRTL ? "right" : "left" }]}
      />
      {input.value && onClear ? <IconButton icon="close-circle" size={20} color={theme.muted} label={t("clearSearch")} onPress={onClear} style={{ marginHorizontal: -12 }} /> : null}
    </View>
  );
}

/** Looks like the search field, opens Browse with the field focused. */
export function SearchButton({ onPress }: { onPress: () => void }) {
  const { t, isRTL } = useSettings();
  const theme = useAppTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="search" accessibilityLabel={t("searchPlaceholder")} style={[styles.search, { backgroundColor: theme.surface, borderColor: theme.line, flexDirection: rowDir(isRTL) }]}>
      <Ionicons name="search" size={20} color={theme.muted} />
      <Text style={{ color: theme.muted, fontSize: 16 }}>{t("searchPlaceholder")}</Text>
    </Pressable>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { isRTL } = useSettings();
  const theme = useAppTheme();
  return (
    <View style={[styles.section, { flexDirection: rowDir(isRTL) }]}>
      <Text style={[textStyle("heading", title), { color: theme.text, flex: 1 }]} accessibilityRole="header">
        {title}
      </Text>
      {action && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" accessibilityLabel={`${action}: ${title}`} style={styles.sectionAction}>
          <Text style={[type.label, { color: theme.accent }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ProgressBar({ percent, color, track }: { percent: number; color?: string; track?: string }) {
  const theme = useAppTheme();
  const { isRTL } = useSettings();
  const pct = Math.max(0, Math.min(100, percent));
  return (
    <View style={[styles.track, { backgroundColor: track ?? theme.sunken, flexDirection: rowDir(isRTL) }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}>
      <View style={{ width: `${pct}%`, backgroundColor: color ?? theme.accent, borderRadius: 2 }} />
    </View>
  );
}

export function EmptyState({ icon, title, body, action, onAction }: { icon: IconName; title: string; body?: string; action?: string; onAction?: () => void }) {
  const theme = useAppTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: theme.sunken }]}>
        <Ionicons name={icon} size={30} color={theme.gold} />
      </View>
      <Text style={[textStyle("heading", title, "center"), { color: theme.text }]}>{title}</Text>
      {body ? <Text style={[type.body, { color: theme.muted, textAlign: "center" }]}>{body}</Text> : null}
      {action && onAction ? <Button label={action} onPress={onAction} style={{ marginTop: 10 }} /> : null}
    </View>
  );
}

export type SheetColors = { surface: string; text: string; line: string };

/** Bottom sheet. `colors` lets the reader pass its own page theme. */
export function Sheet({ visible, onClose, title, colors, children, footer }: { visible: boolean; onClose: () => void; title?: string; colors?: SheetColors; children: React.ReactNode; footer?: React.ReactNode }) {
  const theme = useAppTheme();
  const { t, isRTL } = useSettings();
  const insets = useSafeAreaInsets();
  const c = colors ?? theme;
  return (
    <Modal visible={visible} animationType="slide" transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.sheetRoot}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t("close")} accessibilityRole="button" />
        <View style={[styles.sheet, { backgroundColor: c.surface, marginTop: insets.top + 40 }]}>
          <View style={[styles.grabber, { backgroundColor: c.line }]} />
          {title ? (
            <View style={[styles.sheetHeader, { flexDirection: rowDir(isRTL) }]}>
              <Text style={[textStyle("heading", title), { color: c.text, flex: 1 }]} numberOfLines={2} accessibilityRole="header">
                {title}
              </Text>
              <IconButton icon="close" label={t("close")} onPress={onClose} color={c.text} style={{ marginHorizontal: -10 }} />
            </View>
          ) : null}
          <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: footer ? 8 : insets.bottom + 20 }}>
            {children}
          </ScrollView>
          {footer ? <View style={{ paddingHorizontal: GUTTER, paddingTop: 8, paddingBottom: insets.bottom + 16 }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** A tappable row with an icon, for sheets and settings lists. */
export function ListRow({ icon, label, value, detail, onPress, danger, chevron, color }: { icon?: IconName; label: string; value?: string; detail?: string; onPress?: () => void; danger?: boolean; chevron?: boolean; color?: string }) {
  const theme = useAppTheme();
  const { isRTL } = useSettings();
  const fg = danger ? theme.danger : color ?? theme.text;
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? "button" : undefined} style={({ pressed }) => [styles.listRow, { flexDirection: rowDir(isRTL), opacity: pressed ? 0.6 : 1 }]}>
      {icon ? <Ionicons name={icon} size={22} color={danger ? theme.danger : color ?? theme.accent} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={[{ color: fg, fontSize: 16, lineHeight: 22 }, isRTL && styles.right]}>{label}</Text>
        {detail ? <Text style={[type.caption, { color: theme.muted }, isRTL && styles.right]}>{detail}</Text> : null}
      </View>
      {value ? <Text style={{ color: theme.muted, fontSize: 15 }}>{value}</Text> : null}
      {chevron ? <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={18} color={theme.muted} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: GUTTER, paddingBottom: 10, alignItems: "center", gap: 12 },
  backBar: { paddingHorizontal: 8, paddingBottom: 4, alignItems: "center" },
  iconButton: { width: TOUCH, height: TOUCH, alignItems: "center", justifyContent: "center" },
  button: { minHeight: 52, paddingHorizontal: 22, borderRadius: radius.pill, borderWidth: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  search: { minHeight: 50, marginHorizontal: GUTTER, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 16, alignItems: "center", gap: 10 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 16, paddingVertical: 10 },
  section: { marginTop: 32, marginBottom: 14, paddingHorizontal: GUTTER, alignItems: "center", gap: 12, minHeight: 28 },
  sectionAction: { minHeight: TOUCH, justifyContent: "center", marginVertical: -10 },
  track: { height: 4, borderRadius: 2, overflow: "hidden" },
  empty: { alignItems: "center", gap: 10, paddingHorizontal: 36, paddingVertical: 48 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  sheetRoot: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(10,14,12,0.45)" },
  sheet: { flexShrink: 1, borderTopLeftRadius: 22, borderTopRightRadius: 22, width: "100%", maxWidth: 640, alignSelf: "center" },
  grabber: { width: 38, height: 4, borderRadius: 2, alignSelf: "center", marginTop: 10, marginBottom: 6 },
  sheetHeader: { alignItems: "center", paddingHorizontal: GUTTER, paddingBottom: 4 },
  listRow: { minHeight: 54, alignItems: "center", gap: 14, paddingVertical: 8 },
  right: { textAlign: "right", writingDirection: "rtl" },
});
