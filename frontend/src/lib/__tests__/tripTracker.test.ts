/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { initialTrip, stepTrip, type TripEvent, type TripFix, type TripState } from '../tripTracker.ts';

const STATIONS = [0, 1000, 2000, 3000];

function run(fixes: TripFix[]) {
  let st: TripState = initialTrip();
  const events: TripEvent[] = [];
  for (const f of fixes) {
    const r = stepTrip(st, f, STATIONS);
    st = r.state;
    events.push(...r.events);
  }
  return { st, events };
}

const fix = (sec: number, s: number, speed: number | null, offsetM = 5): TripFix => ({ ts: sec * 1000, s, offsetM, speed });

test('a train that runs, stops at a station and leaves: one arrive, one leave with the stop length', () => {
  const { events } = run([fix(0, 100, 12), fix(10, 400, 14), fix(20, 700, 12), fix(30, 990, 1), fix(40, 1000, 0), fix(75, 1002, 0), fix(80, 1030, 5), fix(90, 1200, 12)]);
  assert.deepEqual(events.map((e) => e.type), ['arrive', 'leave']);
  const leave = events[1] as Extract<TripEvent, { type: 'leave' }>;
  assert.equal(events[0].idx, 1);
  assert.ok(leave.dwellSec >= 50 && leave.dwellSec <= 65, String(leave.dwellSec));
});

test('direction: south-bound when the chainage grows, north-bound when it falls', () => {
  assert.equal(run([fix(0, 100, 10), fix(5, 200, 10)]).st.dir, 'SB');
  assert.equal(run([fix(0, 900, 10), fix(5, 800, 10)]).st.dir, 'NB');
});

test('a walker under the line near a station never counts (no vehicle speed seen first)', () => {
  const { events } = run([fix(0, 990, 1.2), fix(10, 1000, 1.1), fix(20, 1005, 0.4), fix(30, 1010, 1.3)]);
  assert.equal(events.length, 0);
});

test('stopping between stations (a signal) is not a station stop', () => {
  const { events } = run([fix(0, 100, 12), fix(10, 400, 12), fix(20, 500, 0), fix(30, 500, 0), fix(40, 520, 8)]);
  assert.equal(events.length, 0);
});

test('a second stop needs the train to move fast again', () => {
  const { events } = run([fix(0, 100, 12), fix(10, 1000, 0), fix(40, 1200, 3), fix(50, 1010, 0)]);
  assert.deepEqual(events.map((e) => e.type), ['arrive', 'leave']);
});

test('leaving the line closes an open stop', () => {
  const { events, st } = run([fix(0, 100, 12), fix(10, 1000, 0), fix(40, 1000, 0, 300)]);
  assert.deepEqual(events.map((e) => e.type), ['arrive', 'leave']);
  assert.equal(st.atIdx, null);
});

test('phones that give no speed still stop-detect after a fast stretch is known from speed elsewhere', () => {
  const { events } = run([fix(0, 100, 12), fix(10, 990, null), fix(20, 1000, null)]);
  assert.equal(events.filter((e) => e.type === 'arrive').length, 1);
});
