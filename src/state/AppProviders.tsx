import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState, I18nManager, useColorScheme } from "react-native";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { secureSessionStorage } from "../auth/secureStorage";
import { setTokenProvider } from "../api/mobileApi";
import {
  getAccount,
  getAppearance,
  getReaderSettings,
  getUiLanguage,
  saveAccount,
  saveAppearance,
  saveLibrary,
  saveReaderSettings,
  saveUiLanguage,
  type Account,
  type Appearance,
  type UiLanguage,
} from "../storage/localStore";
import { removeSavedBooks } from "../storage/downloads";
import { DEFAULT_READER_SETTINGS, type ReaderSettings } from "../lib/readerSettings";
import { strings, type StringKey } from "../i18n/strings";

// Every screen lays itself out for the app language (isRTL). Without this, a phone set to Arabic would mirror the
// layout a second time and undo it.
I18nManager.allowRTL(false);

/* ---------------------------------------------------------------- settings */

type SettingsContextValue = {
  language: UiLanguage;
  isRTL: boolean;
  setLanguage: (language: UiLanguage) => void;
  /** Text in the app language. `{name}` placeholders are filled from `values`. */
  t: (key: StringKey, values?: Record<string, string | number>) => string;
  appearance: Appearance;
  setAppearance: (appearance: Appearance) => void;
  /** The app is showing its dark theme. */
  dark: boolean;
  readerDefaults: ReaderSettings;
  setReaderDefaults: (settings: ReaderSettings) => void;
  ready: boolean;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<UiLanguage>("en");
  const [readerDefaults, setReaderDefaultsState] = useState<ReaderSettings>(DEFAULT_READER_SETTINGS);
  const [appearance, setAppearanceState] = useState<Appearance>("system");
  const [ready, setReady] = useState(false);
  const systemDark = useColorScheme() === "dark";
  const dark = appearance === "system" ? systemDark : appearance === "dark";

  useEffect(() => {
    (async () => {
      const [lang, prefs, look] = await Promise.all([getUiLanguage(), getReaderSettings(), getAppearance()]);
      if (lang) setLanguageState(lang);
      setAppearanceState(look);
      setReaderDefaultsState(prefs);
      setReady(true);
    })();
  }, []);

  const setLanguage = useCallback((next: UiLanguage) => {
    setLanguageState(next);
    void saveUiLanguage(next);
  }, []);

  const setReaderDefaults = useCallback((next: ReaderSettings) => {
    setReaderDefaultsState(next);
    void saveReaderSettings(next);
  }, []);

  const setAppearance = useCallback((next: Appearance) => {
    setAppearanceState(next);
    void saveAppearance(next);
  }, []);

  const value = useMemo<SettingsContextValue>(
    () => ({
      language,
      isRTL: language === "ar",
      setLanguage,
      t: (key, values) => {
        const text: string = strings[language][key] ?? strings.en[key];
        return values ? text.replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all)) : text;
      },
      appearance,
      setAppearance,
      dark,
      readerDefaults,
      setReaderDefaults,
      ready,
    }),
    [language, setLanguage, appearance, setAppearance, dark, readerDefaults, setReaderDefaults, ready],
  );
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used inside SettingsProvider");
  return ctx;
}

/* ---------------------------------------------------------------- auth */

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabase: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey && !supabaseUrl.includes("your-project")
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          storage: secureSessionStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null;

setTokenProvider(async () => {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
});

type AuthContextValue = {
  session: Session | null;
  /** Who is signed in on this device. Stays set offline, when the session itself cannot be refreshed. */
  account: Account | null;
  /** The stored account has been read. */
  ready: boolean;
  configured: boolean;
  sendCode: (email: string) => Promise<{ error?: string }>;
  verifyCode: (email: string, code: string) => Promise<{ error?: string }>;
  signOut: () => Promise<{ error?: string }>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** Forget an account and take its bought books off the device. */
async function forgetAccount(accountId: string | undefined) {
  await saveAccount(null);
  if (accountId) await saveLibrary(accountId, null);
  await removeSavedBooks((b) => !!b.ownerId);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [ready, setReady] = useState(false);
  const accountId = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!supabase) {
      setReady(true);
      return;
    }
    const client = supabase;
    let active = true;
    const apply = (next: Account | null) => {
      accountId.current = next?.id;
      if (active) setAccount(next);
    };
    const stored = getAccount().then((a) => {
      if (a && !accountId.current) apply(a);
      if (active) setReady(true);
    });
    const { data: sub } = client.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (next) {
        const user: Account = { id: next.user.id, email: next.user.email ?? null };
        const previous = accountId.current;
        apply(user);
        void stored.then(async () => {
          if (previous && previous !== user.id) await forgetAccount(previous);
          await saveAccount(user);
        });
      } else if (event === "SIGNED_OUT") {
        // Signed out here, or the session was revoked. An offline start has no session either, but it reports
        // INITIAL_SESSION, so bought books stay readable.
        void stored.then(async () => {
          const previous = accountId.current;
          apply(null);
          await forgetAccount(previous);
        });
      }
    });
    // Refresh tokens only while the app is in the foreground (Supabase recommendation for React Native).
    client.auth.startAutoRefresh();
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
      appState.remove();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      account,
      ready,
      configured: !!supabase,
      async sendCode(email) {
        if (!supabase) return { error: "not-configured" };
        const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
        return error ? { error: error.message } : {};
      },
      async verifyCode(email, code) {
        if (!supabase) return { error: "not-configured" };
        const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
        return error ? { error: error.message } : {};
      },
      async signOut() {
        if (!supabase) return {};
        const { error } = await supabase.auth.signOut({ scope: "local" });
        return error ? { error: error.message } : {};
      },
    }),
    [session, account, ready],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
