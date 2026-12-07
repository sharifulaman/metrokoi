# Metro Koi — Project Feature Audit

Reviewed on 7 December 2026 from the repository source, build spec, README, app routes, data files, Supabase functions and helper scripts. This audit distinguishes features represented in code from items that still need field verification or production work.

## Product in one sentence

Metro Koi is an unofficial, Bangla-first companion for Dhaka MRT Line 6: it combines timetable estimates with opt-in crowd-sourced train positions, station and gate guidance, journey planning, and read-only transit-card information.

## User-facing feature inventory

| Area | What the project includes | Evidence / current limit |
|---|---|---|
| Live map | Line 6 map, train markers, user location, live connection state, 2D/3D presentation and animated train interpolation | `features/live`, `features/map`, map components. Live observations require a configured Supabase project and participating riders; timetable fallback is labelled estimated. README says the MapLibre 3D basemap is a dev-build follow-up. |
| Timetable and playback | Sun–Thu, Friday and Saturday departure bands, next-train calculations, station-by-station schedule, virtual-clock playback at 1×/10×/60× | `lib/schedule.ts`, timetable screens and JSON data. Holiday handling and ride/dwell calibration are marked unverified in the build spec. |
| Stations | 16 open Line 6 stations, station details, services, departures, route and schedule views | `app/station/[id]/*`, station hooks and static data. Station coordinates and service details need real-world checks. |
| Journey planning | From/to selection, direction, best train, expected travel/arrival, fare display when data exists, active journey and journey history | `features/journey`, `journey-detail`, stores and journey components. Official fare chart is still marked TO FETCH; do not present an invented price. |
| Gates and walking | A/B/C/D gate selection, gate finder/compass, heading/location support, gate-to-platform route guidance and field survey tools | `features/gates`, `gate-tracker`, station gate routes and `gates.json`. Gate points are approximate until surveyed. |
| Rider contribution | Voluntary ride sharing, foreground location session, contribution status/score, automatic ride detection and optional background ride mode | `features/rider`, `features/ride`, `app/rider.tsx`. Background tracking and battery behavior need physical-device testing; permission and consent are part of the flow. |
| NFC transit card | Read-only FeliCa card scan, balance and recent trip history where supported; add/save/manual card flows and wallet UI | `features/card`, `lib/felica.ts`, card routes and `NFC_CARD_READING.md`. No top-up/write capability; real-card validation remains outstanding. Web/Expo Go can be history-only. |
| Notifications | Nearby-station alerts and optional notifications | `features/notify`, settings. Push/disruption alerts and favourites with advance reminders are later scope, not completed features. |
| Language, theme, privacy | Bangla and English, light/dark/system theme, consent/settings, unofficial-app notice and privacy explanation | `i18n`, settings store and More screen. Bangla is the default. |
| Offline and demo | Bundled static station/timetable data, timetable-only fallback, simulation and sample live/history data | Local JSON, `demoLive.ts`, `demoHistory.ts`, `simulation.ts`. Demo data should be identified as demo in any public promotion. |
| Station 3D scene | Station-specific 3D route is present as a screen/experience concept | README explicitly says the interactive scene is not built yet; current scene uses a 2D cross-section fallback. |
| Database status | Database connectivity/status screen and data-backed live service setup | `app/database.tsx`, Supabase schema and edge function. Deployment/configuration is operator work; no project credentials are committed. |

## Architecture and source map

- **Mobile app:** Expo SDK 58, React Native 0.88, TypeScript, Expo Router (`frontend/src/app`).
- **Reusable UI:** theme tokens, shared `ui` and `metro` component catalogs, gallery registry (`frontend/src/components`).
- **State and domain:** Zustand stores, station/train/journey/card models, schedule, geometry, FeliCa, storage and formatting helpers (`frontend/src/store`, `frontend/src/models`, `frontend/src/lib`).
- **Backend:** Supabase Postgres/Realtime and the `fuse` Edge Function. Rider events are validated and fused into train positions; schema, seed SQL and deployment steps are in `supabase/`.
- **Bundled data:** station list and services, line geometry, gate candidates, gate locations, timetable, fares (`frontend/src/data`, mirrored backend data under `supabase/data`).
- **Helper scripts:** `scripts/gen-fuse-data.mjs` regenerates typed fusion-engine data from source JSON; `scripts/apply-gate-survey.mjs` applies surveyed gate coordinates to both app/backend copies. Frontend build scripts generate simulation/Three.js/Leaflet HTML bundles. These are build/data-maintenance helpers, not video-generation scripts.
- **Design and implementation references:** `DHAKA_METRO_LIVE_BUILD_SPEC.md`, `NFC_CARD_READING.md`, `docs/train-tracking-plan.md`, `docs/live-3d-design-analysis.html`, and `docs/map-style-metro-koi.json`.

## Project scripts found

| Script | Purpose |
|---|---|
| `frontend` → `start`, `web`, `android`, `ios` | Run the Expo application on supported targets. |
| `frontend` → `typecheck`, `test`, `check:ui`, `verify`, `lint` | TypeScript, unit/golden tests, component-catalog rules and lint checks. |
| `frontend` → `build:sim`, `build:three`, `build:leaflet` | Generate app-embedded simulation/map HTML assets. |
| `scripts/gen-fuse-data.mjs` | Generate Supabase fusion-engine data from JSON. |
| `scripts/apply-gate-survey.mjs` | Import a field survey into app and backend gate JSON. |
| Supabase CLI steps in `supabase/README.md` | Link/deploy the Edge Function and configure secrets/cron. |

No video, animation export, or TTS script was present before this deliverable.

## Completion and accuracy notes

The core app journeys are implemented, but this is not a finished production release. README/spec identify remaining work: satellite sanity check for track geometry; gate field survey; official fare import; validation of end-to-end/dwell/holiday assumptions; real-device checks for background location/battery and NFC; the actual interactive 3D station scene; and release polish/push alerts. The app is unofficial. Live train positions are only live when riders share location and backend service is configured; otherwise the app falls back to estimates.

## Animated user guide video

`metro-koi-user-guide-bn-female.webm` is the rendered 16:9 video. It teaches a first-time rider why the app helps and how to use it: read LIVE versus ESTIMATED, find stations and service days, plan a route, choose a gate, decide whether to share location, scan a supported card, and set language/theme/alerts. Its card screen is clearly marked as a design sample, and the narration states the app's material limits. Bangla captions and chapter links are included on `metro-koi-interactive-video.html`.

The audio was synthesized as a Bangladesh Bengali female voice (`bn-BD-NabanitaNeural`) after the user approved sending the narration script to Microsoft Edge TTS. Exact copy: `BANGLA_NARRATION_SCRIPT.md`. Render and source files are listed in `VIDEO_EXPORT_GUIDE.md`.
