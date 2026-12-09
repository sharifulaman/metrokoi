/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { RideRow } from '../../models/recording.ts';
import { gpsStats } from '../gpsStats.ts';
import { replayRows } from '../rideReplay.ts';

const STATIONS = [0, 1000, 2000, 3000];
const row = (sec: number, s: number, spd: number, offsetM = 5, acc = 6): RideRow => ({ ts: sec * 1000, lat: 23.8, lng: 90.4, acc, spd, s, offsetM, phase: 'IDLE' });

test('gpsStats: accuracy summary, weak fixes and the longest dropout', () => {
  const g = gpsStats([{ ts: 0, acc: 5 }, { ts: 3000, acc: 10 }, { ts: 30000, acc: 45 }]);
  assert.equal(g.fixes, 3);
  assert.equal(g.minAcc, 5);
  assert.equal(g.maxAcc, 45);
  assert.equal(g.avgAcc, 20);
  assert.equal(g.weak, 1);
  assert.equal(g.maxGapSec, 27);
  assert.equal(gpsStats([]).avgAcc, null);
});

test('replay: an empty recording stays idle and never sees a train', () => {
  const r = replayRows([], STATIONS);
  assert.equal(r.finalPhase, 'IDLE');
  assert.equal(r.everOnTrain, false);
});

test('replay: a pedestrian far from the line is never on a train', () => {
  const rows = Array.from({ length: 20 }, (_, i) => row(i * 3, 500 + i, 1.2, 150));
  assert.equal(replayRows(rows, STATIONS).everOnTrain, false);
});

test('replay is deterministic and counts the fixes whose phase changed', () => {
  const rows = Array.from({ length: 10 }, (_, i) => row(i * 3, 100 + i * 80, 14));
  const a = replayRows(rows, STATIONS);
  const b = replayRows(rows, STATIONS);
  assert.deepEqual(a.phases, b.phases);
  assert.ok(a.changed >= 0 && a.changed <= rows.length);
});
