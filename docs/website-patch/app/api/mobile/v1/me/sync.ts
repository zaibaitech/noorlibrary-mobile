import { createClient } from "@supabase/supabase-js";

/**
 * Shared by me/progress and me/annotations. The database is called as the signed-in reader, with the app's own
 * access token, so row level security applies and no service-role key is involved.
 */
const PAGE = 500;
const MAX_ITEMS = 200;
const headers = { "Cache-Control": "private, no-store" };
const answer = (body: unknown, status = 200) => Response.json(body, { status, headers });

type Row = Record<string, unknown> & { rev: number };
type Kind = { table: string; put: string; toItem: (row: Row) => Record<string, unknown> };

async function reader(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return null;
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await db.auth.getUser(token);
  return error || !data.user ? null : db;
}

export function syncRoute({ table, put, toItem }: Kind) {
  return {
    /** Everything changed since `since`, oldest change first. */
    async GET(request: Request) {
      const db = await reader(request);
      if (!db) return answer({ error: "Sign in required" }, 401);
      const since = new URL(request.url).searchParams.get("since") ?? "0";
      if (!/^\d{1,18}$/.test(since)) return answer({ error: "Bad cursor" }, 400);
      const { data, error } = await db.from(table).select("*").gt("rev", since).order("rev").limit(PAGE);
      if (error) return answer({ error: "Unavailable" }, 500);
      const rows = data as Row[];
      return answer({ items: rows.map(toItem), cursor: String(rows.at(-1)?.rev ?? since), hasMore: rows.length === PAGE });
    },
    /** { items: [...] } in, the stored version of each of them out. */
    async PUT(request: Request) {
      const db = await reader(request);
      if (!db) return answer({ error: "Sign in required" }, 401);
      const body = (await request.json().catch(() => null)) as { items?: unknown } | null;
      const items = body?.items;
      if (!Array.isArray(items) || items.length > MAX_ITEMS) return answer({ error: "Bad request" }, 400);
      const { data, error } = await db.rpc(put, { p_items: items });
      if (error) return answer({ error: "Not saved" }, /^(22|23)/.test(error.code) ? 400 : 500);
      return answer({ items: (data as Row[]).map(toItem) });
    },
  };
}
