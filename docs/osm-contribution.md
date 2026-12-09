# Putting surveyed gates on OpenStreetMap (plan step 5)

Goal: once gate points are really surveyed, add them to OpenStreetMap as station entrances, so every map app (and
this one) can use them. **Nothing is uploaded automatically.** A person adds them by hand and checks each one.

## Before anything: where did the points come from?
- Only points **you or a rider measured on the spot** (the survey tool, GPS at the gate) may go into OSM.
- Points copied from **Google Maps, another map or a photo** must NOT be added: OSM's data licence (ODbL) does not
  allow copying from those. (Source: OSM wiki, "Copyright" / "Google" pages: https://wiki.openstreetmap.org/wiki/Copyright_and_License_FAQ . Have the
  OSM community or a legal adviser confirm if unsure.)
- The Uttara North gates A–D now in `gates.json` were typed in by hand without a recorded source. Do not export them to
  OSM until they are re-measured with the survey tool (or you can say how they were taken).

## Steps
1. Get points: people survey in the app, then `pull-survey.mjs` + `apply-survey.mjs` (see `supabase/README.md`) put the
   agreed points (2+ people, within 40 m) into `frontend/src/data/gates.json` with `approx: false`.
2. Make the file: `node frontend/scripts/export-osm.mjs metro-gates.osm` (gates worse than 20 m are left out;
   `--max-acc 10` is stricter).
3. Open it in JOSM (https://josm.openstreetmap.de), with the OSM data of the station area loaded.
4. Check each entrance by eye: it must sit on the station building edge. Move it if the satellite layer shows the
   door elsewhere. Look for an entrance already mapped there (do not add a duplicate; edit the old one instead).
5. Check the tags against the wiki before uploading: https://wiki.openstreetmap.org/wiki/Tag:railway%3Dsubway_entrance
   and https://wiki.openstreetmap.org/wiki/Key:entrance (the `entrance` values used here: `yes` = both ways,
   `entrance` = entry only, `exit` = exit only). Edit the file's tags if the wiki says otherwise.
6. Upload with your own OSM account and a clear changeset comment (e.g. "Add Dhaka Metro Line 6 station entrances, surveyed
   on the ground"). A small hand-checked batch like this is not an "import", but read the OSM import and automated-edit
   guidelines first: https://wiki.openstreetmap.org/wiki/Import/Guidelines

## What the file contains per entrance
`railway=subway_entrance`, `ref` (A–D), `name` ("<Station> Metro Station Gate <ref>"), `source=survey`, `survey:date`,
and, when known, `entrance` and `opening_hours`. Lift, escalator and landmark answers are not exported (OSM models a
lift as its own object, and the landmark is a note for riders).

## Risks
- A wrong point in OSM is public and gets copied by others: check before you upload.
- OSM mappers may correct or remove an entrance. That is normal; keep your survey date and accuracy so you can discuss it.
