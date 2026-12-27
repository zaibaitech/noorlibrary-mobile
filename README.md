# Noor Library mobile (Android + iOS)

Native bookstore and e-reader for [noorlibrary.app](https://www.noorlibrary.app), built with **Expo SDK 54**, **React Native 0.81**, **Expo Router 6** and **TypeScript**, matching the setup of `zaibaitech/asrar-mobile` (Expo owner `@zaibaitech`).

Four tabs (Home, My Books, Browse, Account), book and author pages, a native reader and email-code sign-in. There are **no purchases in the app** (reader-app model): paid books bought on a Noor Library account appear in My Books after signing in.

- **Offline:** opening a book keeps its text on the device; books can also be downloaded ahead of time. Paid copies are tied to the account and removed on sign-out. The last catalogue and library are kept too.
- **Reader:** page-turn or scroll layout, highlights, notes, bookmarks, search, time left in the chapter. Arabic books turn right to left.
- **Not synced yet:** reading place, bookmarks and notes stay on the device. Syncing needs a Mobile API endpoint.

## Requirements

- Node.js 20 or newer
- Expo Go on a phone, or an EAS build
- For builds: `npm install -g eas-cli` and `eas login` as a member of the `zaibaitech` Expo account

## Setup

```bash
npm install
cp .env.example .env
```

Fill in `.env`:

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | Website that serves Mobile API v1. Default `https://www.noorlibrary.app`. |
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project used by noorlibrary.app (same accounts). |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Public anon key only. Never put a service-role key in the app. |

`.env` is git-ignored. `EXPO_PUBLIC_*` values are embedded in the build, so they must not be secrets.

If the Supabase variables are missing, the app still runs; Account explains that sign-in is not configured.

## Local development

```bash
npm start          # then scan the QR code with Expo Go
npm run android
npm run typecheck  # tsc --noEmit
npm test           # Jest
```

## Mobile API v1

The client (`src/api/mobileApi.ts`) calls:

- `GET /api/mobile/v1/catalog` (also tries `/api/mobile/v1/catalogue`)
- `GET /api/mobile/v1/books/:id`
- `GET /api/mobile/v1/books/:id/content?edition=en|ar&chapter=<chapterId>`
- `GET /api/mobile/v1/me/library` with `Authorization: Bearer <Supabase access token>`

When the service cannot be reached, the app shows the last catalogue it saw, or the one bundled with it. Without a saved copy of a book, the reader can open bundled extracts: the first chapters of Mukhtasar al-Akhdari and Al-Risala, and the free preview of Knowing the Self. No paid full text is bundled. The server remains the authority on ownership.

Before every release, refresh the bundled catalogue from the live one:

```bash
npm run refresh-catalog
```

## Internal Android APK (EAS preview)

```bash
eas build --platform android --profile preview
```

The `preview` profile builds an internal APK (`"buildType": "apk"`). `development` builds an internal development client, and `production` builds an Android App Bundle.

- Android package: `com.zaibaitech.noorlibrary`
- iOS bundle identifier: `com.zaibaitech.noorlibrary`

The first EAS build links the project and writes `extra.eas.projectId` into `app.json`. Do not start a paid build without Mario's approval.

## Project layout

```
app/                 Expo Router screens
  (tabs)/            Home, My Books, Browse, Account
  book/[id].tsx      Book details
  author/[id].tsx    Author page
  reader/[id].tsx    Native reader
src/api/             Mobile API client and types
src/reader/          Paged and scrolling readers, passage rendering, highlight sheet
src/state/           Settings, sign-in, and the shared catalogue / library / downloads
src/theme/           Colours, type scale, layout
src/lib/             Search, access rules, page breaking, author names and the reading path (curation.ts)
src/storage/         Progress, bookmarks, notes, preferences (AsyncStorage); book text (files)
src/auth/            Supabase session storage (expo-secure-store, chunked)
__tests__/           Jest tests
```
