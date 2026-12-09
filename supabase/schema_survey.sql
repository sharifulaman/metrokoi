-- Step 3 (gate survey). Run in Supabase: SQL Editor -> New query -> paste -> Run. Safe to re-run.
-- Phones send gate points and real train stop times through two functions (no direct table access, no names:
-- only a random device id). Anyone can read the counts. Only the service role can read the consensus.

create table if not exists public.gate_surveys (
  device_id text not null check (char_length(device_id) between 8 and 64),
  station_id text not null check (char_length(station_id) between 1 and 40),
  gate text not null check (gate in ('A', 'B', 'C', 'D')),
  lat double precision not null check (lat between 23.6 and 24.0),
  lng double precision not null check (lng between 90.2 and 90.6),
  accuracy_m int check (accuracy_m between 0 and 100),
  entry_exit text check (entry_exit in ('entry', 'exit', 'both')),
  has_lift boolean,
  has_escalator boolean,
  open24h boolean,
  open_from text check (char_length(open_from) <= 5),
  open_to text check (char_length(open_to) <= 5),
  landmark text check (char_length(landmark) <= 80),
  surveyed_at date,
  updated_at timestamptz not null default now(),
  primary key (device_id, station_id, gate)
);
alter table public.gate_surveys enable row level security;
-- no policies: the app only goes through the functions below.

create table if not exists public.stop_logs (
  id bigint generated always as identity primary key,
  device_id text not null check (char_length(device_id) between 8 and 64),
  station_id text not null check (char_length(station_id) between 1 and 40),
  dir text check (dir in ('SB', 'NB')),
  arrive_at timestamptz not null,
  dwell_sec int not null check (dwell_sec between 5 and 600),
  created_at timestamptz not null default now(),
  unique (device_id, station_id, arrive_at)
);
alter table public.stop_logs enable row level security;

create table if not exists public.ride_recordings (
  id text primary key check (char_length(id) between 8 and 64),
  device_id text not null check (char_length(device_id) between 8 and 64),
  kind text not null check (kind in ('metro', 'bus')),
  data jsonb not null check (pg_column_size(data) < 600000),
  created_at timestamptz not null default now()
);
alter table public.ride_recordings enable row level security;

-- One row per device per gate: sending again replaces that phone's earlier point.
create or replace function public.submit_gate_survey(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.gate_surveys as g (device_id, station_id, gate, lat, lng, accuracy_m, entry_exit, has_lift, has_escalator, open24h, open_from, open_to, landmark, surveyed_at, updated_at)
  values (p->>'deviceId', p->>'stationId', p->>'gate', (p->>'lat')::float8, (p->>'lng')::float8, (p->>'accuracyM')::int,
          p->>'entryExit', (p->>'hasLift')::boolean, (p->>'hasEscalator')::boolean, (p->>'open24h')::boolean,
          p->>'openFrom', p->>'openTo', nullif(p->>'landmark', ''), (p->>'surveyedAt')::date, now())
  on conflict (device_id, station_id, gate) do update set
    lat = excluded.lat, lng = excluded.lng, accuracy_m = excluded.accuracy_m, entry_exit = excluded.entry_exit,
    has_lift = excluded.has_lift, has_escalator = excluded.has_escalator, open24h = excluded.open24h,
    open_from = excluded.open_from, open_to = excluded.open_to, landmark = excluded.landmark,
    surveyed_at = excluded.surveyed_at, updated_at = now();
end $$;

-- A batch of real stops: [{deviceId, stationId, dir, arriveTs (ms), dwellSec}, ...] (at most 100).
create or replace function public.submit_stop_logs(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if jsonb_array_length(p) > 100 then raise exception 'too many rows'; end if;
  insert into public.stop_logs (device_id, station_id, dir, arrive_at, dwell_sec)
  select x->>'deviceId', x->>'stationId', x->>'dir', to_timestamp(((x->>'arriveTs')::float8) / 1000), (x->>'dwellSec')::int
  from jsonb_array_elements(p) x
  on conflict do nothing;
end $$;

-- A whole ride recording (the phone's file: rows, marks, stops). One row per recording id; sending again replaces it.
create or replace function public.submit_ride_recording(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.ride_recordings (id, device_id, kind, data)
  values (p->>'id', p->>'deviceId', p->>'kind', p->'data')
  on conflict (id) do update set data = excluded.data, kind = excluded.kind;
end $$;

-- Counts anyone may see: how many people took part, and how many surveyed each gate.
create or replace function public.survey_stats()
returns jsonb language sql security definer set search_path = public stable as $$
  select jsonb_build_object(
    'people', (select count(distinct device_id) from public.gate_surveys),
    'gates', coalesce((select jsonb_agg(jsonb_build_object('stationId', station_id, 'gate', gate, 'people', n)) from (
      select station_id, gate, count(*) as n from public.gate_surveys group by station_id, gate) t), '[]'::jsonb)
  );
$$;

-- The agreed point per gate, for review (service role only). `ok` = at least 2 people and the points agree within 40 m.
create or replace function public.survey_consensus()
returns jsonb language sql security definer set search_path = public stable as $$
  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) from (
    select station_id as "stationId", gate,
      percentile_cont(0.5) within group (order by lat) as lat,
      percentile_cont(0.5) within group (order by lng) as lng,
      round(percentile_cont(0.5) within group (order by accuracy_m))::int as "accuracyM",
      count(*)::int as people,
      round(greatest((max(lat) - min(lat)) * 111320, (max(lng) - min(lng)) * 111320 * cos(radians(23.8))))::int as "spreadM",
      (count(*) >= 2 and greatest((max(lat) - min(lat)) * 111320, (max(lng) - min(lng)) * 111320 * cos(radians(23.8))) <= 40) as ok,
      mode() within group (order by entry_exit) as "entryExit",
      mode() within group (order by has_lift) as "hasLift",
      mode() within group (order by has_escalator) as "hasEscalator",
      mode() within group (order by open24h) as open24h,
      max(surveyed_at)::text as "surveyedAt"
    from public.gate_surveys group by station_id, gate order by station_id, gate
  ) t;
$$;

revoke all on function public.submit_gate_survey(jsonb), public.submit_stop_logs(jsonb), public.submit_ride_recording(jsonb), public.survey_stats(), public.survey_consensus() from public;
grant execute on function public.submit_gate_survey(jsonb), public.submit_stop_logs(jsonb), public.submit_ride_recording(jsonb), public.survey_stats() to anon, authenticated;
grant execute on function public.survey_consensus() to service_role;
