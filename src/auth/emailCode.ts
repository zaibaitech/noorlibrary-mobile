import type { AuthError, SupabaseClient } from "@supabase/supabase-js";
import type { StringKey } from "../i18n/strings";

/** Sign-in by emailed code. The same steps create the account when the address is new. */
type Result = { error?: StringKey };

function explain(error: AuthError): StringKey {
  if (error.name === "AuthRetryableFetchError" || !error.status) return "authOffline";
  if (error.status === 429) return "authTooMany";
  if (error.code === "otp_expired") return "authWrongCode";
  if (error.code === "email_address_invalid" || error.code === "validation_failed") return "invalidEmail";
  return "authFailed";
}

export async function requestCode(client: SupabaseClient, email: string): Promise<Result> {
  const { error } = await client.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
  return error ? { error: explain(error) } : {};
}

export async function confirmCode(client: SupabaseClient, email: string, code: string): Promise<Result> {
  // "email" covers both the first code of a new account and every later one.
  const { error } = await client.auth.verifyOtp({ email: email.trim(), token: code, type: "email" });
  return error ? { error: explain(error) } : {};
}

/** Sign out of this device. Works offline: Supabase then reports that it could not tell the server, which is no failure here. */
export async function endSession(client: SupabaseClient): Promise<Result> {
  const { error } = await client.auth.signOut({ scope: "local" });
  if (!error) return {};
  const { data } = await client.auth.getSession();
  return data.session ? { error: "signOutFailed" } : {};
}

/** The digits of a typed or pasted code, including Arabic ones. */
export const codeDigits = (text: string) =>
  text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/\D/g, "")
    .slice(0, 6);
