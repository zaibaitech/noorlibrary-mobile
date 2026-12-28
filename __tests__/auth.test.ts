import { createClient } from "@supabase/supabase-js";
import { codeDigits, confirmCode, endSession, requestCode } from "../src/auth/emailCode";

/* The real Supabase client against a stand-in for its server. */
const user = { id: "u1", email: "new@example.com", aud: "authenticated" };
const session = { access_token: "h.eyJleHAiOjk5OTk5OTk5OTl9.s", refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: 9999999999, user };

function setup(answer: (path: string) => { status: number; body?: unknown } | "offline") {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const fetcher = (async (input: string, init?: RequestInit) => {
    const path = new URL(input).pathname;
    calls.push({ path, body: init?.body ? JSON.parse(String(init.body)) : {} });
    const a = answer(path);
    if (a === "offline") throw new TypeError("Network request failed");
    return new Response(a.status === 204 ? null : JSON.stringify(a.body ?? {}), { status: a.status, headers: { "Content-Type": "application/json", "x-supabase-api-version": "2024-01-01" } });
  }) as unknown as typeof fetch;
  const client = createClient("https://iftewbtrsheoyiikfjoe.supabase.co", "sb_publishable_test", { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: fetcher } });
  return { client, calls };
}
const failed = (code: string, status: number) => ({ status, body: { code, message: code } });

describe("sign in or create account", () => {
  it("asks for a code and lets a new address create its account", async () => {
    const { client, calls } = setup(() => ({ status: 200 }));
    expect(await requestCode(client, " new@example.com ")).toEqual({});
    expect(calls[0]).toMatchObject({ path: "/auth/v1/otp", body: { email: "new@example.com", create_user: true } });
  });

  it("signs in with the code, and out again", async () => {
    const { client, calls } = setup((path) => (path.endsWith("/verify") ? { status: 200, body: session } : { status: 204 }));
    const events: string[] = [];
    client.auth.onAuthStateChange((event) => void events.push(event));
    expect(await confirmCode(client, "new@example.com", "123456")).toEqual({});
    expect(calls[0].body).toMatchObject({ email: "new@example.com", token: "123456", type: "email" });
    expect((await client.auth.getSession()).data.session?.user.id).toBe("u1");
    expect(await endSession(client)).toEqual({});
    expect((await client.auth.getSession()).data.session).toBeNull();
    expect(events).toEqual(expect.arrayContaining(["SIGNED_IN", "SIGNED_OUT"]));
  });

  it("signs out of the device without internet, and says so", async () => {
    const { client } = setup((path) => (path.endsWith("/verify") ? { status: 200, body: session } : "offline"));
    await confirmCode(client, "new@example.com", "123456");
    expect(await endSession(client)).toEqual({});
    expect((await client.auth.getSession()).data.session).toBeNull();
  });

  it("explains what went wrong", async () => {
    expect(await confirmCode(setup(() => failed("otp_expired", 403)).client, "a@b.co", "000000")).toEqual({ error: "authWrongCode" });
    expect(await requestCode(setup(() => failed("over_email_send_rate_limit", 429)).client, "a@b.co")).toEqual({ error: "authTooMany" });
    expect(await requestCode(setup(() => "offline").client, "a@b.co")).toEqual({ error: "authOffline" });
    expect(await requestCode(setup(() => failed("unexpected_failure", 400)).client, "a@b.co")).toEqual({ error: "authFailed" });
  });

  it("reads codes typed or pasted in any digits", () => {
    expect([codeDigits("123 456"), codeDigits("١٢٣٤٥٦"), codeDigits("Code: 98-76-54-32")]).toEqual(["123456", "123456", "987654"]);
  });
});
