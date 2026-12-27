import React, { useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useAuth, useSettings } from "../../src/state/AppProviders";
import { useAppTheme } from "../../src/theme/useAppTheme";
import { ChipRow } from "../../src/components/Chips";
import { ReaderSettingsControls } from "../../src/components/ReaderSettingsControls";

const PRIVACY_URL = "https://www.noorlibrary.app/privacy";

export default function AccountScreen() {
  const { t, language, setLanguage, isRTL, readerDefaults, setReaderDefaults } = useSettings();
  const theme = useAppTheme();
  const auth = useAuth();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [showDelete, setShowDelete] = useState(false);

  const align = isRTL ? styles.rtl : null;

  async function sendCode() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setMessage(t("invalidEmail"));
      return;
    }
    setBusy(true);
    setMessage(null);
    const { error } = await auth.sendCode(email);
    setBusy(false);
    if (error) setMessage(error);
    else setStep("code");
  }

  async function verify() {
    if (!/^\d{6}$/.test(code.trim())) {
      setMessage(t("invalidCode"));
      return;
    }
    setBusy(true);
    setMessage(null);
    const { error } = await auth.verifyCode(email, code);
    setBusy(false);
    if (error) setMessage(error);
    else {
      setStep("email");
      setCode("");
    }
  }

  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }]}>
        {auth.session ? (
          <>
            <Text style={[{ color: theme.muted, fontSize: 13 }, align]}>{t("signedInAs")}</Text>
            <Text style={[styles.email, { color: theme.text }, align]}>{auth.email}</Text>
            <Pressable onPress={() => auth.signOut()} style={[styles.buttonOutline, { borderColor: theme.accent }]} accessibilityRole="button">
              <Text style={{ color: theme.accent, fontWeight: "700" }}>{t("signOut")}</Text>
            </Pressable>
          </>
        ) : !auth.configured ? (
          <Text style={[{ color: theme.muted }, align]}>{t("signInNotConfigured")}</Text>
        ) : (
          <>
            <Text style={[styles.heading, { color: theme.text }, align]}>{t("signInTitle")}</Text>
            <Text style={[{ color: theme.muted, marginTop: 6, lineHeight: 20 }, align]}>{t("signInHelp")}</Text>
            {step === "email" ? (
              <>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder={t("emailPlaceholder")}
                  placeholderTextColor={theme.muted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  textContentType="emailAddress"
                  style={[styles.input, { borderColor: theme.line, color: theme.text, backgroundColor: theme.background }]}
                />
                <Pressable onPress={sendCode} disabled={busy} style={[styles.button, { backgroundColor: theme.accent }]} accessibilityRole="button">
                  {busy ? <ActivityIndicator color={theme.accentText} /> : <Text style={[styles.buttonText, { color: theme.accentText }]}>{t("sendCode")}</Text>}
                </Pressable>
              </>
            ) : (
              <>
                <Text style={[{ color: theme.text, marginTop: 12 }, align]}>
                  {t("codeSent")} {email.trim()}
                </Text>
                <TextInput
                  value={code}
                  onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
                  placeholder={t("codePlaceholder")}
                  placeholderTextColor={theme.muted}
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  maxLength={6}
                  style={[styles.input, styles.code, { borderColor: theme.line, color: theme.text, backgroundColor: theme.background }]}
                />
                <Pressable onPress={verify} disabled={busy} style={[styles.button, { backgroundColor: theme.accent }]} accessibilityRole="button">
                  {busy ? <ActivityIndicator color={theme.accentText} /> : <Text style={[styles.buttonText, { color: theme.accentText }]}>{t("verifyCode")}</Text>}
                </Pressable>
                <Pressable
                  onPress={() => {
                    setStep("email");
                    setCode("");
                    setMessage(null);
                  }}
                  style={{ marginTop: 12, alignItems: "center" }}
                >
                  <Text style={{ color: theme.accent }}>{t("changeEmail")}</Text>
                </Pressable>
              </>
            )}
            {message ? <Text style={[styles.error, align]}>{message}</Text> : null}
          </>
        )}
      </View>

      <Text style={[styles.sectionTitle, { color: theme.text }, align]}>{t("language")}</Text>
      <ChipRow
        value={language}
        onChange={setLanguage}
        options={[
          { value: "en", label: "English" },
          { value: "ar", label: "العربية" },
        ]}
      />

      <Text style={[styles.sectionTitle, { color: theme.text }, align]}>{t("readerDefaults")}</Text>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }]}>
        <ReaderSettingsControls settings={readerDefaults} onChange={setReaderDefaults} textColor={theme.text} mutedColor={theme.muted} accent={theme.accent} line={theme.line} surface={theme.background} />
      </View>

      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }]}>
        <Pressable onPress={() => Linking.openURL(PRIVACY_URL)} accessibilityRole="link" style={styles.linkRow}>
          <Text style={[{ color: theme.accent, fontSize: 15, fontWeight: "600" }, align]}>{t("privacy")}</Text>
        </Pressable>
        <View style={[styles.divider, { backgroundColor: theme.line }]} />
        <Pressable onPress={() => setShowDelete((v) => !v)} accessibilityRole="button" style={styles.linkRow}>
          <Text style={[{ color: theme.text, fontSize: 15, fontWeight: "600" }, align]}>{t("deleteAccount")}</Text>
        </Pressable>
        {showDelete ? (
          <View style={{ marginTop: 8 }}>
            <Text style={[styles.heading, { color: theme.text, fontSize: 16 }, align]}>{t("deleteAccountTitle")}</Text>
            <Text style={[{ color: theme.muted, marginTop: 6, lineHeight: 20 }, align]}>{t("deleteAccountBody")}</Text>
            <Pressable onPress={() => Linking.openURL(PRIVACY_URL)} style={[styles.buttonOutline, { borderColor: theme.accent }]} accessibilityRole="link">
              <Text style={{ color: theme.accent, fontWeight: "700" }}>{t("openPrivacy")}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginTop: 16, padding: 16, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  heading: { fontSize: 18, fontWeight: "700" },
  email: { fontSize: 17, fontWeight: "600", marginTop: 4 },
  rtl: { textAlign: "right", writingDirection: "rtl" },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, marginTop: 14 },
  code: { letterSpacing: 6, textAlign: "center", fontSize: 22 },
  button: { marginTop: 12, borderRadius: 10, paddingVertical: 12, alignItems: "center" },
  buttonText: { fontWeight: "700", fontSize: 15 },
  buttonOutline: { marginTop: 14, borderRadius: 10, paddingVertical: 10, alignItems: "center", borderWidth: 1 },
  error: { color: "#a33b2a", marginTop: 10 },
  sectionTitle: { fontSize: 17, fontWeight: "700", marginTop: 22, marginHorizontal: 16 },
  linkRow: { paddingVertical: 8 },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 4 },
});
