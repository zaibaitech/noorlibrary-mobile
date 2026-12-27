/** Noor Library's own Supabase project. Accounts, purchases and synced reading data live here and nowhere else. */
export const SUPABASE_PROJECT = "iftewbtrsheoyiikfjoe";
const SUPABASE_URL = `https://${SUPABASE_PROJECT}.supabase.co`;

/** The project a classic anon key was issued for. The newer `sb_publishable_` keys do not say. */
function projectOfKey(key: string): string | null {
  try {
    const payload = key.split(".")[1];
    return payload ? ((JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { ref?: string }).ref ?? null) : null;
  } catch {
    return null;
  }
}

/**
 * Connection details, or null when they are missing or belong to another project. The build machine shares its
 * account with other apps, and signing readers in to the wrong database must be impossible, not just unlikely.
 */
export function supabaseConfig(url: string | undefined, key: string | undefined): { url: string; key: string } | null {
  if (!url || !key || url.trim().replace(/\/+$/, "") !== SUPABASE_URL) return null;
  const project = projectOfKey(key);
  return project && project !== SUPABASE_PROJECT ? null : { url: SUPABASE_URL, key: key.trim() };
}
