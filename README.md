# Metro Koi (মেট্রো কই)

Unofficial live tracker for Dhaka MRT Line 6, built from
[`DHAKA_METRO_LIVE_BUILD_SPEC.md`](DHAKA_METRO_LIVE_BUILD_SPEC.md).
Train positions come from riders who opt in to share GPS; the timetable is the
fallback and is always labelled *Estimated*.

```
frontend/   Expo SDK 58 · React Native · TypeScript · expo-router   (the app UI)
supabase/   Postgres · Realtime · Edge Function (live-train fusion)  (the whole backend)
```

## Run it

**Backend**: Supabase. One-time setup (SQL files, deploy the `fuse` function, cron) is in
[`supabase/README.md`](supabase/README.md). Put the project URL and anon key in `frontend/.env.local`
(see `frontend/.env.example`).

**Frontend**:

```bash
cd frontend
npm install
npx expo start            # press w for web, or scan with Expo Go
```

The app works offline too. With no Supabase keys, or no signal, it shows timetable estimates and
the connection pill reads *Offline · timetable only*.

**Timetable playback** needs no location permission and no riders. Press ▶ on
the Live map, or tap a band on the Timetable screen, and the map runs the
official schedule on a virtual clock (1× / 10× / 60×). It follows one train
from station to station. When the line is closed (at night, or on Friday
morning), playback starts at the next first train. Train pages
(`/train/SB-0710`) show every stop with its scheduled time, at any time of day.

## Checks

| Command | What it verifies |
|---|---|
| `cd frontend && npm run verify` | TypeScript, schedule engine golden tests, UI rules (no hex/inline styles in `src/app` or `src/features`; every component has `index/types/gallery` and a gallery entry) |
| `node --test supabase/functions/fuse/engine.test.ts` | fusion engine: snapping, direction, Kalman fusion of two riders, rejection rules, session limits, expiry, state save/restore |

The schedule golden file is `frontend/src/lib/__tests__/schedule_cases.json`.
Its values were generated independently of the engine.

## Data provenance

| Data | Source | Status |
|---|---|---|
| Timetable bands | DTCA / Rapid Pass (`metro.pdf`), spec §4.2 | verified 2026-11-06 |
| Station coordinates, chainage, track | OpenStreetMap relation 15060935 via `go run ./cmd/fetch-osm` (© OSM contributors, ODbL) | fetched 2026-11-06 · **still needs the satellite sanity check (spec §4.3 step 5)** |
| Gates A–D | default corners (spec §18.2) | coordinates, lifts and landmarks need a field survey; 5 OSM entrance candidates in `data/gate_candidates.json` |
| Fares | — | **TO FETCH**: official DMTCL chart → `admin import-fares`; the app shows "Fare chart unavailable" until then |
| End-to-end 40 min, dwell 30 s, holiday = Friday | spec §4.4 | UNVERIFIED defaults (env `END_TO_END_MIN`, `DWELL_SEC`, `HOLIDAY_AS`) |

## Status vs. spec build tasks (§15)

| # | Task | Status |
|---|---|---|
| 1–2 | Scaffold, tokens, i18n (bn/en), light/dark, component kit + `/dev/gallery` + rule check | done |
| 3 | `fetch-osm` → stations.json, line6.geojson, gate candidates | done |
| 4 | Map | real OSM track drawn as SVG (works in Expo Go/web). The MapLibre 3D basemap (needs a dev build) drops in behind the same `MapView3D` props |
| 5 | Schedule engine TS + Go, shared golden tests | done |
| 6–7 | Timetable, Station, Journey, Gates, Inside-route screens | done (offline-capable) |
| 8 | Go REST + WS + Postgres/Redis + Docker Compose | done |
| 9–10 | Estimated trains, fusion engine + simulator | done |
| 11 | Rider mode on device | flow, permissions, streaming done; background location and battery need real-device field tests |
| 12 | Station 3D scene (three.js / r3f) | **not built**: the screen and panel exist, and the scene area uses the 2D cross-section fallback |
| 13 | NFC | balance + last ~20 trips read from MRT / Rapid Pass (FeliCa, read-only) — see `NFC_CARD_READING.md`. Needs a dev/store build (not Expo Go); decoder unit-tested, **not yet tested on a real card** |
| 14–15 | Polish, push alerts, store release | not started |

## Build and deploy (run in `frontend/`)

| Command | What it does |
|---|---|
| `npm run check` | typecheck + tests |
| `npm run build:web` | web build into `dist/` |
| `npm run deploy:web` | check, web build, then publish to Cloudflare Pages (`metrokoi`, branch `main`). Needs `npx wrangler login` once |
| `npm run build:android` | Android test build (APK) on EAS, preview profile. Needs `npx eas-cli login` once. The upload is ~5 MB because `.easignore` (repo root) keeps `android/`, `node_modules` and `.env` out |
| `npm run build:android:release` | Android store build (production profile) |
| `npm run build:ios` | iPhone build (needs an Apple developer account) |
| `npm run build:all` | web build + Android test build |

The EAS builds read the `EXPO_PUBLIC_*` keys from the EAS environment, not from `.env`.

### GitHub Actions (`.github/workflows/`)

| Workflow | When | What |
|---|---|---|
| `check.yml` | every pull request and push to `main` | typecheck + tests |
| `web-deploy.yml` | push to `main` touching `frontend/`, or by hand | check, web build, Cloudflare Pages deploy |
| `android-apk.yml` | by hand | APK built on GitHub's machines (debug-signed), under the run's Artifacts |
| `android-build.yml` | by hand | starts an EAS cloud build (needs `EXPO_TOKEN`) |

Repository secrets to add (Settings > Secrets and variables > Actions): `CLOUDFLARE_API_TOKEN` (permission
"Cloudflare Pages: Edit"), `CLOUDFLARE_ACCOUNT_ID`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`,
`EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`, and `EXPO_TOKEN` for the EAS one. The EXPO_PUBLIC values end up inside the app, so use the anon
key only, never a service key.
