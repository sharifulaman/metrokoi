import type { RidePhase } from '@/lib/rideDetector';

/** One GPS point of a ride recording, with what the ride detector decided at that fix. */
export interface RideRow {
  ts: number;
  lat: number;
  lng: number;
  acc: number | null;
  spd: number | null;
  /** chainage (m from Uttara North) of the nearest point on the line */
  s: number;
  /** distance from the line (m) */
  offsetM: number;
  phase: RidePhase;
}

/** A button press during the ride: "I am at the station now" / "the train is leaving". The hand-made ground truth. */
export interface RecordingMark {
  ts: number;
  type: 'arrive' | 'leave';
  stationId: string;
}

export interface RecordingStop {
  stationId: string;
  arriveTs: number;
  leaveTs: number;
  dwellSec: number;
}

/** A finished ride recording, kept on the phone until it is sent. */
export interface Recording {
  id: string;
  kind: 'metro' | 'bus';
  dir: 'SB' | 'NB' | null;
  fromId: string | null;
  toId: string | null;
  /** the scheduled train, e.g. SB-0810 (typed by the recorder) */
  trainId: string | null;
  startedAt: number;
  endedAt: number;
  rows: RideRow[];
  marks: RecordingMark[];
  /** stops the app worked out by itself */
  stops: RecordingStop[];
  /** the detector said ON_TRAIN at some point */
  detectedOnTrain: boolean;
  sentAt?: number;
}
