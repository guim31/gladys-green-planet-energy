// -----------------------------------------------------------------------------
// The scene triggers, on the real prices of 3 December 2026 (Berlin time):
// which events go out when a quarter hour begins, and only once.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePrices } from '../src/gpe.js';
import { slotsOfDay } from '../src/prices.js';
import { eventsForSlot, THRESHOLDS, TRIGGER } from '../src/triggers.js';
import { createWorld, fixture } from './helpers/world.js';

const slots = parsePrices(fixture('prices-2026-12-02_04.json').result);
const day = slotsOfDay(slots, '2026-12-03');
const at = (iso) => day.find((slot) => slot.start.getTime() === Date.parse(iso));
const eventsAt = (iso) => {
  const slot = at(iso);
  const previous = slots[slots.indexOf(slot) - 1] ?? null;
  return eventsForSlot({ daySlots: day, slot, previous, slots });
};

test('the cheapest quarter hour of the day starts the shortest windows', () => {
  const events = eventsAt('2026-12-03T02:00:00Z'); // 03:00
  const windows = events.filter((e) => e.key === TRIGGER.CHEAPEST_WINDOW);
  assert.ok(windows.some((e) => e.data.duration === '15'));
  const quarter = windows.find((e) => e.data.duration === '15');
  assert.deepEqual(quarter.data, {
    duration: '15',
    average_price: 0.4662,
    start_time: '03:00',
    end_time: '03:15',
  });
  // Every duration has exactly one start in the day.
  const starts = new Map();
  for (const slot of day) {
    const previous = slots[slots.indexOf(slot) - 1];
    for (const event of eventsForSlot({ daySlots: day, slot, previous, slots })) {
      if (event.key === TRIGGER.CHEAPEST_WINDOW) {
        assert.ok(!starts.has(event.data.duration), event.data.duration);
        starts.set(event.data.duration, event.data.start_time);
      }
    }
  }
  assert.equal(starts.size, 8);
});

test('the price going below a threshold fires once per threshold crossed', () => {
  // 09:45 at 1.0316, 10:00 at 0.9852: below 1.00 only.
  const events = eventsAt('2026-12-03T09:00:00Z');
  const below = events.filter((e) => e.key === TRIGGER.PRICE_BELOW);
  assert.deepEqual(
    below.map((e) => e.data.threshold),
    ['1.00'],
  );
  assert.equal(below[0].data.price, 0.9852);
  assert.equal(below[0].data.start_time, '10:00');
  assert.match(below[0].data.end_time, /^\d{2}:\d{2}$/);
  // Every threshold is crossed downwards as often as the curve does.
  for (const threshold of THRESHOLDS) {
    const limit = Number(threshold);
    let crossings = 0;
    for (let i = 1; i < day.length; i += 1) {
      if (day[i].price < limit && day[i - 1].price >= limit) {
        crossings += 1;
      }
    }
    let fired = 0;
    for (const slot of day) {
      const previous = slots[slots.indexOf(slot) - 1];
      fired += eventsForSlot({ daySlots: day, slot, previous, slots }).filter(
        (e) => e.key === TRIGGER.PRICE_BELOW && e.data.threshold === threshold,
      ).length;
    }
    // Midnight compares with the last quarter hour of the day before.
    const midnight = day[0].price < limit && slots[slots.indexOf(day[0]) - 1].price >= limit;
    assert.equal(fired, crossings + (midnight ? 1 : 0), threshold);
  }
});

test('no threshold event without the quarter hour before', () => {
  const slot = at('2026-12-03T09:00:00Z');
  const events = eventsForSlot({ daySlots: day, slot, previous: null, slots });
  assert.equal(events.filter((e) => e.key === TRIGGER.PRICE_BELOW).length, 0);
});

test('a quarter hour fires once, even across a restart', async () => {
  const first = await createWorld({ at: '2026-12-03T02:00:30Z' });
  const count = first.gladys.fake.sceneEvents.length;
  assert.ok(count > 0);
  await first.app.cycle();
  assert.equal(first.gladys.fake.sceneEvents.length, count);
  // The container restarts a minute later, on the same /data.
  const second = await createWorld({ at: '2026-12-03T02:01:30Z', dataDir: first.dataDir });
  assert.equal(second.gladys.fake.sceneEvents.length, 0);
});

test('a quarter hour that began too long ago fires nothing', async () => {
  const world = await createWorld({ at: '2026-12-03T02:07:00Z' });
  assert.equal(world.gladys.fake.sceneEvents.length, 0);
});
