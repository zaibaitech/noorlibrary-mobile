import React, { useEffect, useState } from "react";
import { Linking, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Constants from "expo-constants";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Segmented } from "../../src/components/Chips";
import { Button, ListRow, ScreenHeader, Sheet } from "../../src/components/ui";
import { formatDate } from "../../src/components/StaleNotice";
import { PRIVACY_URL } from "../../src/lib/links";
import { codeDigits } from "../../src/auth/emailCode";
import type { StringKey } from "../../src/i18n/strings";
import { useAuth, useSettings } from "../../src/state/AppProviders";
import { useSync } from "../../src/state/SyncProvider";
import { useLibrary } from "../../src/state/LibraryProvider";
import { formatBytes } from "../../src/storage/downloads";
import { GUTTER, radius } from "../../src/theme/layout";
import { textStyle, type } from "../../src/theme/type";
import { useAppTheme } from "../../src/theme/useAppTheme";

export default function AccountScreen() {
  const { t, language, setLanguage, appearance, setAppearance, isRTL } = useSettings();
  const theme = useAppTheme();
  const router = useRouter();
  const { account, configured, signOut } = useAuth();
  const { entries, saved, remove, staleSince } = useLibrary();
  const sync = useSync();
  /** The book the reader came from, to go back to once signed in. */
  const { book } = useLocalSearchParams<{ book?: string }>();
  const backToBook = () => {
    if (!book) return;
    router.setParams({ book: undefined });
    router.dismissTo({ pathname: "/book/[id]", params: { id: book } });
  };
  const [sheet, setSheet] = useState<null | "signOut" | "downloads" | "delete">(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const align = { textAlign: isRTL ? "right" : "left" } as const;
  const bytes = saved.reduce((sum, b) => sum + b.bytes, 0);
  const downloads = new Set(saved.map((b) => b.bookId)).size;
  const close = () => {
    setSheet(null);
    setError(false);
  };

  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <ScreenHeader title={t("tabAccount")} />

      {account ? (
        <Card>
          <Text style={[type.caption, { color: theme.muted }, align]}>{t("signedInAs")}</Text>
          <Text style={[type.label, { color: theme.text, fontSize: 17, lineHeight: 24 }, align]}>{account.email}</Text>
          <Text style={[type.caption, { color: theme.muted, marginTop: 4 }, align]}>{t(entries.length === 1 ? "booksOnAccountOne" : "booksOnAccount", { n: entries.length })}</Text>
          <View style={{ height: 6 }} />
          <ListRow
            icon={sync.status === "synced" ? "cloud-done-outline" : "sync-outline"}
            label={t("syncTitle")}
            detail={
              sync.status === "syncing"
                ? t("syncing")
                : sync.status === "unsupported"
                  ? t("syncUnsupported")
                  : sync.status === "synced" && sync.lastSyncedAt
                    ? t("syncedAt", { date: new Date(sync.lastSyncedAt).toLocaleString(language === "ar" ? "ar" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) })
                    : t("syncPending")
            }
            onPress={sync.status === "syncing" ? undefined : () => void sync.syncNow()}
          />
        </Card>
      ) : (
        <SignInCard configured={configured} onDone={backToBook} />
      )}

      <Group title={t("appSettings")}>
        <Text style={[styles.setting, { color: theme.text }, align]}>{t("language")}</Text>
        <Segmented value={language} onChange={setLanguage} options={[{ value: "en", label: "English" }, { value: "ar", label: "العربية" }]} />
        <Text style={[styles.setting, { color: theme.text, marginTop: 16 }, align]}>{t("appearance")}</Text>
        <Segmented value={appearance} onChange={setAppearance} options={[{ value: "system", label: t("themeSystem") }, { value: "light", label: t("themeLight") }, { value: "dark", label: t("themeDark") }]} />
        <View style={{ height: 8 }} />
        <ListRow icon="text-outline" label={t("readerDefaults")} chevron onPress={() => router.push("/reading-settings")} />
        <ListRow
          icon="arrow-down-circle-outline"
          label={t("downloads")}
          detail={downloads ? t(downloads === 1 ? "downloadsDetailOne" : "downloadsDetail", { n: downloads, size: formatBytes(bytes) }) : t("downloadedEmpty")}
          chevron={downloads > 0}
          onPress={downloads ? () => setSheet("downloads") : undefined}
        />
      </Group>

      <Group title={t("about")}>
        <ListRow icon="shield-checkmark-outline" label={t("privacy")} chevron onPress={() => void Linking.openURL(PRIVACY_URL)} />
        {account ? <ListRow icon="log-out-outline" label={t("signOut")} onPress={() => setSheet("signOut")} /> : null}
        <ListRow icon="trash-outline" label={t("deleteAccount")} danger onPress={() => setSheet("delete")} />
      </Group>

      <Text style={[type.caption, { color: theme.muted, textAlign: "center", marginTop: 24 }]}>
        {t("appName")} {Constants.expoConfig?.version ?? ""}
        {staleSince ? ` · ${t("lastUpdated", { date: formatDate(staleSince, language) })}` : ""}
      </Text>

      <Sheet visible={sheet === "signOut"} onClose={close} title={t("signOut")}>
        <Text style={[type.body, { color: theme.muted, marginBottom: 18 }, align]}>{t("signOutBody")}</Text>
        {error ? <Text style={[type.caption, { color: theme.danger, marginBottom: 10 }, align]}>{t("signOutFailed")}</Text> : null}
        <Button
          kind="danger"
          label={t("signOut")}
          busy={busy}
          onPress={async () => {
            setBusy(true);
            const result = await signOut();
            setBusy(false);
            if (result.error) setError(true);
            else close();
          }}
        />
      </Sheet>
      <Sheet visible={sheet === "downloads"} onClose={close} title={t("downloads")}>
        <Text style={[type.body, { color: theme.muted, marginBottom: 18 }, align]}>{t("removeAllBody", { size: formatBytes(bytes) })}</Text>
        <Button
          kind="danger"
          label={t("removeAll")}
          onPress={() => {
            void remove("all");
            close();
          }}
        />
      </Sheet>
      <Sheet visible={sheet === "delete"} onClose={close} title={t("deleteAccountTitle")}>
        <Text style={[type.body, { color: theme.muted, marginBottom: 18 }, align]}>{t("deleteAccountBody")}</Text>
        <Button kind="outline" label={t("openPrivacy")} onPress={() => void Linking.openURL(PRIVACY_URL)} />
      </Sheet>
    </ScrollView>
  );
}

/** Supabase sends one code a minute to an address. */
const RESEND_AFTER_S = 60;

function SignInCard({ configured, onDone }: { configured: boolean; onDone: () => void }) {
  const { t, isRTL } = useSettings();
  const theme = useAppTheme();
  const auth = useAuth();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<StringKey | null>(null);
  const [sentAt, setSentAt] = useState(0);
  const [now, setNow] = useState(0);
  const wait = Math.max(0, Math.ceil(RESEND_AFTER_S - (now - sentAt) / 1000));
  const align = { textAlign: isRTL ? "right" : "left" } as const;
  const field = [styles.input, { borderColor: theme.line, color: theme.text, backgroundColor: theme.background }];

  useEffect(() => {
    if (step !== "code") return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step]);

  async function run(action: () => Promise<{ error?: StringKey }>, done: () => void) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    const { error } = await action();
    setBusy(false);
    if (error) setMessage(error);
    else done();
  }
  const sendCode = () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setMessage("invalidEmail");
    void run(
      () => auth.sendCode(email),
      () => {
        setCode("");
        setSentAt(Date.now());
        setNow(Date.now());
        setStep("code");
      },
    );
  };
  const verify = (digits = code) => (digits.length === 6 ? void run(() => auth.verifyCode(email, digits), onDone) : setMessage("invalidCode"));

  if (!configured) {
    return (
      <Card>
        <Text style={[type.body, { color: theme.muted }, align]}>{t("signInNotConfigured")}</Text>
      </Card>
    );
  }
  return (
    <Card>
      <Text style={[textStyle("heading", t("signInOrCreate")), { color: theme.text }]} accessibilityRole="header">
        {t("signInOrCreate")}
      </Text>
      {step === "code" ? <Text style={[type.body, { color: theme.muted, marginTop: 4 }, align]}>{`${t("codeSent")} ${email.trim()}`}</Text> : null}
      {step === "email" ? (
        <>
          <TextInput
            value={email}
            onChangeText={setEmail}
            onSubmitEditing={sendCode}
            placeholder={t("emailPlaceholder")}
            placeholderTextColor={theme.muted}
            accessibilityLabel={t("email")}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            style={field}
          />
          <Text style={[type.caption, { color: theme.muted, marginBottom: 14 }, align]}>{t("signInHelp")}</Text>
          <Button label={t("sendCode")} busy={busy} onPress={sendCode} />
        </>
      ) : (
        <>
          <TextInput
            value={code}
            onChangeText={(v) => {
              const digits = codeDigits(v);
              setCode(digits);
              if (digits.length === 6 && digits !== code) verify(digits);
            }}
            onSubmitEditing={() => verify()}
            autoFocus
            placeholder={t("codePlaceholder")}
            placeholderTextColor={theme.muted}
            accessibilityLabel={t("codePlaceholder")}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            style={[field, code ? styles.code : { textAlign: "center" }]}
          />
          <Button label={t("verifyCode")} busy={busy} onPress={() => verify()} />
          <ListRow icon="refresh-outline" label={wait ? t("resendIn", { n: wait }) : t("resendCode")} color={wait ? theme.muted : theme.accent} onPress={wait || busy ? undefined : sendCode} />
          <ListRow
            icon="mail-outline"
            label={t("changeEmail")}
            color={theme.accent}
            onPress={() => {
              setStep("email");
              setCode("");
              setMessage(null);
            }}
          />
        </>
      )}
      {message ? (
        <Text style={[type.caption, { color: theme.danger, marginTop: 10 }, align]} accessibilityLiveRegion="polite">
          {t(message)}
        </Text>
      ) : null}
    </Card>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  const theme = useAppTheme();
  return <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }]}>{children}</View>;
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useAppTheme();
  const { isRTL } = useSettings();
  return (
    <View style={{ marginTop: 26 }}>
      <Text style={[textStyle("heading", title, undefined, isRTL), { color: theme.text, marginHorizontal: GUTTER, marginBottom: -4 }]} accessibilityRole="header">
        {title}
      </Text>
      <Card>{children}</Card>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: GUTTER, marginTop: 14, padding: 16, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  setting: { ...type.label, marginBottom: 8 },
  input: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, minHeight: 52, fontSize: 16, marginTop: 14, marginBottom: 12 },
  code: { letterSpacing: 8, textAlign: "center", fontSize: 24 },
});
