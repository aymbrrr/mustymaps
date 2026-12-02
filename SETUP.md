# Setup

Dev environment for Musty's Map. No Mac required — Expo Go runs on any phone.

Repo layout:

```
mustymaps/
  supabase/migrations/   database schema + campus seed data
  packages/frontend/     Expo app
  packages/backend/      reserved, empty for now
```

---

## Prerequisites

- Node 20+
- Git
- **Expo Go** app on your phone (App Store / Play Store)
- Phone and laptop on the same Wi-Fi

The project is on **Expo SDK 57**. iOS Expo Go only ever supports the newest SDK,
so when Expo ships a new one we have to upgrade in step — see Troubleshooting.

Only if you're changing the database:

- Supabase CLI — `brew install supabase/tap/supabase`

---

   ```bash
   supabase link --project-ref <project-ref>
   supabase db push
   ```

   This creates the `locations` / `reports` / `profiles` tables, the
   `location_live_status` view, and seeds the campus locations.

---

## Every Developer

```bash
git clone https://github.com/aymbrrr/mustymaps.git
cd mustymaps/packages/frontend
npm install
cp .env.example .env
```

Fill in `.env` with the values from Discord:

```
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
```

---

## Running the App with Expo Go

From `packages/frontend`:

```bash
npm start
```

Metro starts and prints a **QR code** in your terminal, plus a URL like
`exp://192.168.1.42:8081`.

**On iPhone**

1. Open the built-in **Camera** app (not Expo Go)
2. Point it at the QR code in your terminal
3. Tap the "Open in Expo Go" banner that appears

**On Android**

1. Open the **Expo Go** app
2. Tap **Scan QR code** on the Home tab
3. Point it at the QR code in your terminal

The app downloads the JS bundle and launches. Leave the terminal running —
saving a file hot-reloads the app on your phone.

**Useful keys while Metro is running**

| Key | Does |
|---|---|
| `r` | Reload the app |
| `j` | Open debugger |
| `m` | Toggle the dev menu on device |
| `?` | Show all commands |
| `Ctrl+C` | Stop the server |

**If the QR code won't connect**

The default mode needs your phone and laptop on the same network. Campus Wi-Fi
often blocks device-to-device traffic. Use tunnel mode instead — slower, but
works on any network:

```bash
npm run start:tunnel
```

Then scan the new QR code the same way.

---

## Database Changes

Migrations in `supabase/migrations/` are the source of truth. We share one dev
database — a bad migration breaks everyone.

- Never edit a migration that's already pushed. Add a new numbered file.
- Announce in Discord before running `supabase db push`
- The staleness and cooldown windows are SQL functions (`status_window()`,
  `report_cooldown()`) defined once in `001_initial_schema.sql` — change them
  there, not in scattered queries
- If you change tables, regenerate the client types:

  ```bash
  cd packages/frontend
  npx supabase gen types typescript --project-id <ref> > src/types/supabase.ts
  ```

---

## Spot Photos

Photos live in the public `spot-photos` Storage bucket, created by
`004_spot_photos_bucket.sql`. Public URLs mean `expo-image` fetches a photo once
per device and then serves it from disk, including across app launches.

Only use photos we own or that are openly licensed — shoot them on campus, or
pull from Cal Poly's media library or Wikimedia Commons. **Do not** use Google
Places or Street View images: their terms forbid storing the image bytes, so
they can't be cached this way.

To add one:

1. Resize to roughly 1200px on the long edge and save as JPEG (under 5 MB — the
   bucket rejects anything larger).
2. Upload to `seed/<spot id>/<n>.jpg`, where the spot id matches
   `SEED_SPOTS` in `src/data/fixtures.ts` (`klib`, `1901`, `vg`, …):

   ```bash
   cd packages/frontend
   npx supabase storage cp ./klib-1.jpg ss:///spot-photos/seed/klib/1.jpg
   ```

   Or drag it into Storage → spot-photos in the Supabase dashboard.

3. Reference it in that spot's `photos` array:

   ```ts
   import { spotPhotoUrl } from './spotPhotos';
   // ...
   photos: [spotPhotoUrl('seed/klib/1.jpg')],
   ```

The first entry is the one screens show. Spots with an empty `photos` array fall
back to the striped placeholder, as does any path that 404s.

---

## Checks Before Pushing

From `packages/frontend`:

```bash
npm run typecheck     # tsc --noEmit
npm run lint          # eslint
npm test              # jest — TE7 suite in src/**/__tests__
npm run test:vitest   # vitest — logic suite in tests/
```

From the repo root:

```bash
npm run format      # prettier
```

---

## TestFlight Builds

Builds run on EAS (Expo's cloud), so you do not need a local Xcode that can
compile the project. Config lives in `packages/frontend/eas.json`. Run
everything below from `packages/frontend`.

### Already done — do not repeat

The EAS project is **`@closetu/mustymaps`**, pinned by `owner` and
`extra.eas.projectId` in `app.json`. Don't run `eas init` again; it would create
a second project under your own account and builds would diverge.

`EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are already set
on that project for both the `production` and `preview` environments, so they
apply to everyone's builds. This matters because EAS builds from **git** and
`.env.local` is gitignored, so it is never uploaded — without these,
`src/lib/supabase.ts` throws on launch in a built app. Check them with:

```bash
npx eas-cli env:list --environment production
```

They hold the public anon key, which is designed to ship inside the client and
is guarded by RLS. **Never** upload a service-role key.

All you need yourself is `npx eas-cli login` with access to the `closetu`
account.

### Build and submit

```bash
npx eas-cli build --platform ios --profile production
npx eas-cli submit --platform ios --profile production
```

`submit` prompts for the Apple ID, team, and App Store Connect app ID the first
time and remembers them. The App Store Connect app record must already exist
with bundle ID `edu.calpoly.mustymaps`.

`buildNumber` is **not** in `app.json` on purpose — `eas.json` sets
`appVersionSource: "remote"`, so EAS tracks and increments it server-side. This
avoids build-number merge conflicts when several of us edit `app.json`. Bump
`expo.version` in `app.json` by hand for a user-visible version change.

### Internal vs external testers

Internal TestFlight (up to 100 people on the App Store Connect team) needs **no
Apple review**. Start there. External testing needs Beta App Review, which will
check at least these, none of which are done yet:

- **In-app account deletion.** Required by Guideline 5.1.1(v) for any app with
  sign-up. `SupabaseAuthGateway.deleteAccount()` currently throws; it needs an
  edge function or security-definer RPC that deletes the caller's own account.
- **A demo account in the review notes.** The DB trigger only allows
  `@calpoly.edu` signups, so a reviewer cannot create an account (Guideline 2.1).
- **A privacy policy URL** in App Store Connect.
- **No visible placeholders.** The "search coming soon" buttons in `MapScreen`
  and `FeedScreen` are the kind of thing reviewers flag.

---

## Rules

- `.env` is gitignored — keep it that way
- Never commit real keys, including in `.env.example`
- `node_modules/` and `.expo/` are gitignored

---

## Troubleshooting

| Problem | Fix |
|---|---|
| "Project is incompatible with this version of Expo Go" | Expo Go for iOS only supports the newest SDK. Upgrade the project: `npx expo install expo@^<latest> && npx expo install --fix`, then `npx expo-doctor`. You cannot install an older Expo Go on iOS. |
| Changed `.env` and nothing happened | Restart with `npx expo start --clear` |
| Phone can't reach the dev server | Same Wi-Fi, or use `npm run start:tunnel` |
| Hermes / URL protocol error on launch | `expo-sqlite/localStorage/install` must stay the first import in `App.tsx` |
| Map is empty | Schema not pushed, or `.env` is wrong. Check Supabase → Table Editor → `locations` has rows |
| Every pin is grey | Expected with no data — grey means no reports in the last 90 minutes |
| "You already reported this spot recently" | Working as intended, 10-minute cooldown per user per location |
| Location always fails in simulator | Test GPS on a physical device |
| Dependency version errors | `npx expo install --fix` — don't manually bump pinned versions |
