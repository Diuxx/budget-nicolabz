import test from 'node:test';
import assert from 'node:assert/strict';
import {
  eclipseProgress,
  eventPeriods,
  SEASON_PERIODS,
  LAST_KNOWN_YEAR,
  SCENE_NAMES,
  sceneFor,
} from '../src/scripts/ui/background/calendar.js';
import { SCENES } from '../src/scripts/ui/background/scenes.js';

const on = (year, month, day, hour = 12) =>
  sceneFor(new Date(year, month - 1, day, hour), { events: true });

test('an event replaces the season from its first to its last day', () => {
  assert.equal(on(2026, 12, 17, 23), 'winter');
  assert.equal(on(2026, 12, 18, 0), 'christmas');
  assert.equal(on(2026, 12, 26, 23), 'christmas');
  assert.equal(on(2026, 12, 27, 0), 'winter');
  assert.equal(on(2027, 2, 8), 'lunar-new-year');
  assert.equal(on(2027, 2, 9), 'winter');
});

test('New Year continues into January', () => {
  assert.equal(on(2026, 12, 31), 'new-year');
  assert.equal(on(2027, 1, 1, 23), 'new-year');
  assert.equal(on(2027, 1, 2), 'winter');
});

test('Diwali interrupts Halloween for one day', () => {
  assert.deepEqual(
    [28, 29, 30].map((day) => on(2027, 10, day)),
    ['halloween', 'diwali', 'halloween'],
  );
});

test('seasons ignore events, and a year without known dates keeps its season', () => {
  assert.equal(sceneFor(new Date(2026, 11, 25), { events: false }), 'winter');
  assert.equal(on(LAST_KNOWN_YEAR + 1, 3, 9), 'spring');
});

test('the eclipse follows the absolute time of the event', () => {
  const at = (hour, minute) => new Date(Date.UTC(2027, 7, 2, hour, minute));
  assert.equal(eclipseProgress(at(7, 59)), null);
  assert.equal(eclipseProgress(at(10, 5)), null);
  assert.ok(Math.abs(eclipseProgress(at(9, 1)) - 0.5) < 0.02);
  assert.equal(sceneFor(at(9, 1), { events: true }), 'eclipse');
  assert.equal(sceneFor(at(9, 1), { events: false }), 'summer');
});

test('the settings give the current or next dates of every scene', () => {
  const periods = eventPeriods(new Date(2026, 11, 24));
  assert.equal(periods.christmas, '18 au 26 déc.');
  assert.equal(periods['new-year'], '31 déc. au 1 janv.');
  assert.equal(periods.holi, '22 mars');
  assert.equal(eventPeriods(new Date(LAST_KNOWN_YEAR + 1, 0, 1)).holi, '');
  assert.equal(eventPeriods(new Date(2028, 0, 1)).eclipse, '');
  assert.deepEqual(
    Object.keys({ ...SEASON_PERIODS, ...periods }).sort(),
    Object.keys(SCENE_NAMES).sort(),
  );
});

test('movable events are known for at least one more year', () => {
  assert.ok(
    LAST_KNOWN_YEAR > new Date().getFullYear(),
    'Add the next dates to MOVABLE_EVENTS in src/scripts/ui/background/calendar.js',
  );
});

test('every scene of the calendar has a drawing', () => {
  assert.deepEqual(Object.keys(SCENES).sort(), Object.keys(SCENE_NAMES).sort());
});
