// Stops an EAS build whose Supabase variables are missing or point at another app's project, instead of shipping an
// app that cannot sign anyone in. The same rule is applied at run time in src/auth/supabaseProject.ts.
const URL = "https://iftewbtrsheoyiikfjoe.supabase.co";

module.exports = function withNoorSupabase(config) {
  if (process.env.EAS_BUILD !== "true") return config;
  const url = (process.env.EXPO_PUBLIC_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const key = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || "").trim();
  if (url !== URL) throw new Error(`EXPO_PUBLIC_SUPABASE_URL must be ${URL} (Noor Library). Fix the variable in this build's EAS environment.`);
  if (!key) throw new Error("EXPO_PUBLIC_SUPABASE_ANON_KEY is missing from this build's EAS environment.");
  let ref;
  try {
    ref = JSON.parse(Buffer.from(key.split(".")[1], "base64").toString()).ref;
  } catch {
    // A publishable key names no project.
  }
  if (ref && !URL.includes(ref)) throw new Error("EXPO_PUBLIC_SUPABASE_ANON_KEY belongs to another Supabase project.");
  return config;
};
