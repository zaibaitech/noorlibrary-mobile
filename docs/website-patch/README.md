# Changes needed on the website (`zaibaitech/zaibaitech-library`)

The app works without these: links open the browser, and reading data stays on the device until the service exists. Written without access to the website's code, so check paths (`app/` or `src/app/`) and the two environment variable names against it. The migration has been run on PostgreSQL 16, not on the live project.

## 1. Sync of places, bookmarks, highlights and notes

1. Run `supabase/migrations/20261228090000_mobile_reading_sync.sql` on project `iftewbtrsheoyiikfjoe`.
2. Copy `app/api/mobile/v1/me/` (one shared file, two routes).

| Call | Answer |
|---|---|
| `GET /api/mobile/v1/me/progress?since=<cursor>` | `{ items, cursor, hasMore }`, oldest change first |
| `PUT /api/mobile/v1/me/progress` with `{ items }` (up to 200) | `{ items }`: the stored version of each item sent |
| `GET` / `PUT /api/mobile/v1/me/annotations` | the same |

All need `Authorization: Bearer <Supabase access token>`; without one, `401 {"error":"Sign in required"}`. The newest `updatedAt` wins. Removed marks keep a `deletedAt`. Everything is deleted with the account.

## 2. Links that open the app

Copy `public/.well-known/` and fill in:

- `REPLACE_WITH_PLAY_APP_SIGNING_SHA256`: Play Console > Noor Library > Test and release > App integrity > App signing key certificate.
- `REPLACE_WITH_EAS_KEYSTORE_SHA256`: `npx eas-cli credentials -p android` (for APKs installed directly).
- `REPLACE_WITH_APPLE_TEAM_ID`: Apple Developer > Membership.

In `next.config`:

```js
async headers() {
  return [{ source: "/.well-known/apple-app-site-association", headers: [{ key: "Content-Type", value: "application/json" }] }];
},
async redirects() {
  return [{ source: "/book/:id", destination: "/books/:id", permanent: true }];
},
```

`/book/<id>` and `/author/<id>` are 404 on the website today (27 December 2026). The app shares `/books/<id>`, which works for everyone, and opens all three forms. It does not share author links until the website has an author page.

## 3. Vercel Firewall

Exempt `/api/mobile/` and `/.well-known/` from the security challenge. The app, Google and Apple cannot answer it.
