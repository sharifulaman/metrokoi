// Gate survey <-> Supabase (supabase/schema_survey.sql): plain REST calls to the functions, no login, no names.
import type { Recording } from '@/models/recording';
import type { StopLog, SurveyPoint } from '@/store/survey';

import { config } from './config';

export interface SurveyStats {
  people: number;
  gates: { stationId: string; gate: string; people: number }[];
}

export const surveyServerOn = () => !!config.supabaseUrl && !!config.supabaseAnonKey;

async function rpc<T>(fn: string, body: unknown): Promise<T | null> {
  if (!surveyServerOn()) return null;
  try {
    const res = await fetch(`${config.supabaseUrl}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: config.supabaseAnonKey, Authorization: `Bearer ${config.supabaseAnonKey}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    const text = await res.text();
    return text ? (JSON.parse(text) as T) : (true as T);
  } catch {
    return null;
  }
}

/** Sends one gate point. True when the server took it (so it can be marked sent). */
export async function submitGate(p: SurveyPoint, deviceId: string): Promise<boolean> {
  const r = await rpc('submit_gate_survey', {
    p: {
      deviceId,
      stationId: p.stationId,
      gate: p.gate,
      lat: p.lat,
      lng: p.lng,
      accuracyM: p.accuracyM,
      entryExit: p.entryExit,
      hasLift: p.hasLift,
      hasEscalator: p.hasEscalator,
      open24h: p.open24h,
      openFrom: p.openFrom,
      openTo: p.openTo,
      landmark: p.landmark,
      surveyedAt: p.surveyedAt,
    },
  });
  return r != null;
}

/** Sends real train stop times, at most 100 at a time. */
export async function submitStops(stops: StopLog[], deviceId: string): Promise<boolean> {
  if (!stops.length) return true;
  const r = await rpc('submit_stop_logs', { p: stops.slice(0, 100).map((s) => ({ deviceId, stationId: s.stationId, dir: s.dir, arriveTs: s.arriveTs, dwellSec: s.dwellSec })) });
  return r != null;
}

export async function fetchSurveyStats(): Promise<SurveyStats | null> {
  return rpc<SurveyStats>('survey_stats', {});
}

/** Sends a whole ride recording (rows, hand marks, stops). */
export async function submitRecording(r: Recording, deviceId: string): Promise<boolean> {
  const { id, kind, sentAt: _sent, ...data } = r;
  return (await rpc('submit_ride_recording', { p: { id, deviceId, kind, data } })) != null;
}
