import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AppState, I18nManager } from "react-native";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { secureSessionStorage } from "../auth/secureStorage";
import { setTokenProvider } from "../api/mobileApi";
import { getReaderSettings, getUiLanguage, saveReaderSettings, saveUiLanguage, type UiLanguage } from "../storage/localStore";
import { DEFAULT_READER_SETTINGS, type ReaderSettings } from "../lib/readerSettings";
import { strings, type StringKey } from "../i18n/strings";

/* ---------------------------------------------------------------- settings */

type SettingsContextValue = {
  language: UiLanguage;
  isRTL: boolean;
  setLanguage: (language: UiLanguage) => void;
  t: (key: StringKey) => string;
  readerDefaults: ReaderSettings;
  setReaderDefaults: (settings: ReaderSettings) => void;
  ready: boolean;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<UiLanguage>("en");
  const [readerDefaults, setReaderDefaultsState] = useState<ReaderSettings>(DEFAULT_READER_SETTINGS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Layout direction is handled per screen (we do not force a native reload when switching language).
    I18nManager.allowRTL(true);
    (async () => {
      const [lang, prefs] = await Promise.all([getUiLanguage(), getReaderSettings()]);
      if (lang) setLanguageState(lang);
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

  const value = useMemo<SettingsContextValue>(
    () => ({
      language,
      isRTL: language === "ar",
      setLanguage,
      t: (key) => strings[language][key] ?? strings.en[key],
      readerDefaults,
      setReaderDefaults,
      ready,
    }),
    [language, setLanguage, readerDefaults, setReaderDefaults, ready],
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
  email: string | null;
  loading: boolean;
  configured: boolean;
  sendCode: (email: string) => Promise<{ error?: string }>;
  verifyCode: (email: string, code: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(!!supabase);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    client.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setLoading(false);
    });
    const { data: sub } = client.auth.onAuthStateChange((_event, next) => setSession(next));
    // Refresh tokens only while the app is in the foreground (Supabase recommendation for React Native).
    client.auth.startAutoRefresh();
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    });
    return () => {
      sub.subscription.unsubscribe();
      appState.remove();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      email: session?.user?.email ?? null,
      loading,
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
        if (supabase) await supabase.auth.signOut();
      },
    }),
    [session, loading],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
