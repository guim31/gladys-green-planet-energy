// -----------------------------------------------------------------------------
// When the integration asks Green Planet Energy again (an hour at most), what
// the device shows, and who drives it: the container's own timer (Gladys#3198:
// the core may never call onPoll), the core's onPoll only as a fallback.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createApp } from '../src/app.js';
import { buildDevice, FEATURE } from '../src/device.js';
import { normalizeConfig } from '../src/config.js';
import { CALENDAR_KEY } from '../src/calendar.js';
import { createFakeApi, createGladys, createWorld, FIXTURES, last } from './helpers/world.js';

const MINUTE = 60 * 1000;

/** Run one cycle a minute from the current clock, for `minutes`. */
async function runFor(world, minutes) {
  for (let i = 0; i < minutes; i += 1) {
    world.clock.advance(MINUTE);
    await world.app.cycle();
  }
}

test('the device shows the prices of the day, tomorrow and the wind', async () => {
  const { gladys } = await createWorld(); // 3 December, 10:00 in Berlin
  assert.equal(last(gladys, FEATURE.PRICE_NOW), 0.9852);
  assert.equal(last(gladys, FEATURE.PRICE_AVG_TODAY), 0.8627);
  assert.equal(last(gladys, FEATURE.PRICE_MIN_TODAY), 0.4662);
  assert.equal(last(gladys, FEATURE.PRICE_MAX_TODAY), 1.3817);
  assert.equal(last(gladys, FEATURE.CHEAPEST_TIME_TODAY), '03:00');
  assert.equal(last(gladys, FEATURE.PRICE_AVG_TOMORROW), 0.7829);
  assert.equal(last(gladys, FEATURE.PRICE_MIN_TOMORROW), 0.5044);
  assert.equal(last(gladys, FEATURE.PRICE_MAX_TOMORROW), 1.0815);
  assert.equal(last(gladys, FEATURE.CHEAPEST_TIME_TOMORROW), '23:45');
  assert.equal(last(gladys, FEATURE.WIND_SIGNAL), 95);
  assert.equal(last(gladys, FEATURE.WIND_SURPLUS), 1);
});

test('the prices an hour, the wind every 3 hours and after midnight', async () => {
  const world = await createWorld({ at: '2026-12-03T07:00:00Z' });
  assert.equal(world.api.count('prices'), 1);
  assert.equal(world.api.count('wind'), 1);
  // Yesterday to tomorrow, in German days; the wind of today only.
  assert.deepEqual(
    [world.api.requests[0].body.params.von, world.api.requests[0].body.params.bis],
    ['2026-12-02', '2026-12-04'],
  );
  assert.deepEqual(
    [world.api.requests[1].body.params.von, world.api.requests[1].body.params.bis],
    ['2026-12-03', '2026-12-03'],
  );
  await runFor(world, 59);
  assert.equal(world.api.count('prices'), 1);
  await runFor(world, 1);
  assert.equal(world.api.count('prices'), 2);
  assert.equal(world.api.count('wind'), 1);
  await runFor(world, 120);
  assert.equal(world.api.count('prices'), 4);
  assert.equal(world.api.count('wind'), 2);
});

test('a new day reads the wind signal of that day at once', async () => {
  const world = await createWorld({ at: '2026-12-03T22:30:00Z' }); // 23:30
  assert.equal(world.api.count('wind'), 1);
  await runFor(world, 29);
  assert.equal(world.api.count('wind'), 1);
  await runFor(world, 1); // 00:00 on the 4th
  assert.equal(world.api.count('wind'), 2);
  assert.deepEqual(
    [world.api.requests.at(-1).body.params.von, world.api.requests.at(-1).body.params.bis],
    ['2026-12-04', '2026-12-04'],
  );
});

test("before tomorrow's prices: the cheapest time tomorrow says so, then follows", async () => {
  const world = await createWorld({
    at: '2026-12-03T11:00:00Z',
    answers: { prices: withoutDay(FIXTURES.prices, '04.12.26') },
  });
  assert.equal(last(world.gladys, FEATURE.CHEAPEST_TIME_TOMORROW), 'Pas encore publié');
  const nudges = world.gladys.fake.widgetRefreshes.length;

  world.api.answers.prices = FIXTURES.prices; // published
  await runFor(world, 60);
  assert.equal(last(world.gladys, FEATURE.CHEAPEST_TIME_TOMORROW), '23:45');
  assert.ok(world.gladys.fake.widgetRefreshes.length > nudges, 'new prices nudge the widget');
});

test('an answer missing a day never erases the known prices of that day', async () => {
  const world = await createWorld();
  const empty = structuredClone(FIXTURES.prices);
  for (const key of ['datum', 'wert', 'wertBoersenpreis', 'datumVP', 'wertVP']) {
    empty.result[key] = [];
  }
  world.api.answers.prices = empty;
  await runFor(world, 60);
  assert.equal(world.api.count('prices'), 2);
  const snapshot = world.app.market.snapshot();
  assert.equal(snapshot.todaySlots.length, 96);
  assert.equal(snapshot.tomorrowSlots.length, 96);
  assert.deepEqual(world.gladys.fake.connectionStatus, { connected: true });
});

test('a failure keeps the known prices and retries an hour later', async () => {
  const world = await createWorld();
  assert.deepEqual(world.gladys.fake.connectionStatus, { connected: true });

  world.api.down = true;
  await runFor(world, 60);
  const attempts = () => world.api.count('prices');
  assert.equal(attempts(), 2);
  assert.equal(world.gladys.fake.connectionStatus.connected, false);
  assert.match(world.gladys.fake.connectionStatus.message.en, /last known prices/);
  await runFor(world, 59);
  assert.equal(attempts(), 2, 'one request an hour at most, failures included');
  // The quarter hours changed meanwhile: the current price follows the known data.
  assert.equal(last(world.gladys, FEATURE.PRICE_NOW), 0.9372); // 11:45
  await runFor(world, 1);
  assert.equal(attempts(), 3);
  assert.equal(world.api.count('wind'), 1, 'no wind request while the endpoint fails');

  world.api.down = false;
  await runFor(world, 60);
  assert.equal(attempts(), 4);
  assert.deepEqual(world.gladys.fake.connectionStatus, { connected: true });
  // The status is sent on a change only.
  assert.equal(world.gladys.fake.connectionStatuses.length, 3);
});

test('a failed wind signal does not fail the prices', async () => {
  const world = await createWorld({ answers: { wind: { status: 502, body: {} } } });
  assert.deepEqual(world.gladys.fake.connectionStatus, { connected: true });
  assert.equal(last(world.gladys, FEATURE.PRICE_NOW), 0.9852);
  assert.equal(last(world.gladys, FEATURE.WIND_SIGNAL), undefined);
});

test('a day without prices says so in the Configuration screen', async () => {
  const world = await createWorld({ at: '2027-01-03T10:00:00Z' });
  assert.equal(world.gladys.fake.connectionStatus.connected, false);
  assert.match(world.gladys.fake.connectionStatus.message.en, /no price for today/);
  assert.equal(last(world.gladys, FEATURE.PRICE_NOW), undefined);
});

test('the energy calendar receives every price once, then only what changes', async () => {
  const world = await createWorld();
  const entries = world.gladys.fake.energyCalendars[CALENDAR_KEY];
  assert.equal(entries.length, 288);
  assert.deepEqual(entries[0], { starts_at: '2026-12-01T23:00:00.000Z', value: 0.4335 });
  const calls = () =>
    world.gladys.fake.requests.filter((r) => r.path === '/energy/calendar').length;
  const before = calls();
  await runFor(world, 60); // a refresh, same prices: nothing sent
  assert.equal(calls(), before);
});

test('the "Refresh now" action reads Green Planet Energy and reports what it got', async () => {
  const world = await createWorld();
  // Within 5 minutes of the last read: the known prices, no request.
  const early = await world.gladys.fake.action('refresh');
  assert.equal(early.success, true);
  assert.equal(world.api.count('prices'), 1);
  world.clock.advance(5 * MINUTE);
  const ack = await world.gladys.fake.action('refresh');
  assert.equal(ack.success, true);
  assert.equal(world.api.count('prices'), 2);
  assert.match(ack.data.message.en, /96 quarter hours today, 96 tomorrow/);
  assert.match(ack.data.message.fr, /Prix actuel : 0,985 €\/kWh/);

  world.api.down = true;
  world.clock.advance(5 * MINUTE);
  const failed = await world.gladys.fake.action('refresh');
  assert.equal(failed.success, false);
  assert.match(failed.error.fr, /injoignable \(Green Planet Energy unreachable \(ENOTFOUND\)\)/);
  assert.match(failed.error.de, /nicht erreichbar/);
});

test('the "Refresh now" action fails in red on a day without prices', async () => {
  const world = await createWorld({ at: '2027-01-03T10:00:00Z' });
  const ack = await world.gladys.fake.action('refresh');
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /ne publie aucun prix/);
});

test('the states refresh on the container timer alone, without onPoll', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: new Date('2026-12-03T08:58:00Z') });
  const api = createFakeApi();
  const gladys = createGladys();
  gladys.fake.devices = [buildDevice(gladys, normalizeConfig())];
  t.mock.method(gladys, 'onPoll', () => {});
  const app = createApp(gladys, {
    fetch: api.fetch,
    dataDir: mkdtempSync(join(tmpdir(), 'gladys-green-planet-energy-')),
  });
  await gladys.connect();
  assert.equal(last(gladys, FEATURE.PRICE_NOW), 1.0316); // 09:45-10:00

  // Two minutes later, 10:00 in Berlin: the timer alone moves the price.
  for (let i = 0; i < 3; i += 1) {
    t.mock.timers.tick(MINUTE);
    for (let j = 0; j < 20; j += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }
  }
  assert.equal(last(gladys, FEATURE.PRICE_NOW), 0.9852);
  assert.equal(gladys.onPoll.mock.callCount(), 1, 'replaced by a mock: the core could not call it');
  app.stop();
});

test("the core's onPoll runs a cycle only when the timer missed one", async () => {
  const world = await createWorld();
  const device = world.gladys.fake.discoveredDevices[0];
  const before = world.api.requests.length;
  world.clock.advance(MINUTE);
  assert.deepEqual(await world.gladys.fake.poll(device), { success: true });
  // An hour after the last cycle: the stalled timer is replaced.
  world.clock.advance(61 * MINUTE);
  assert.deepEqual(await world.gladys.fake.poll(device), { success: true });
  assert.equal(world.api.requests.length, before + 1, 'one refresh of the prices');
});

test('a device added later receives all its states at once', async () => {
  const world = await createWorld({ created: false });
  assert.equal(world.gladys.fake.states.length, 0);
  const [device] = world.gladys.fake.discoveredDevices;
  await world.gladys.fake.deviceCreated(device);
  assert.equal(last(world.gladys, FEATURE.PRICE_NOW), 0.9852);
  assert.equal(
    new Set(world.gladys.fake.states.map((s) => s.device_feature_external_id)).size,
    device.features.length,
  );
});

/** A price answer without the labels of one day (`DD.MM.YY`). */
function withoutDay(body, prefix) {
  const copy = structuredClone(body);
  const keep = copy.result.datum.map((label) => !label.startsWith(prefix));
  for (const key of ['datum', 'wert', 'wertBoersenpreis']) {
    copy.result[key] = copy.result[key].filter((_, i) => keep[i]);
  }
  return copy;
}

test('a calendar the core refuses is sent again after 15 minutes, not every minute', async () => {
  const api = createFakeApi();
  const gladys = createFakeGladys({}); // no calendar declared: 403
  gladys.fake.devices = [buildDevice(gladys, normalizeConfig())];
  let current = Date.parse('2026-12-03T09:00:00Z');
  const app = createApp(gladys, {
    fetch: api.fetch,
    now: () => current,
    timers: false,
    dataDir: mkdtempSync(join(tmpdir(), 'gladys-green-planet-energy-')),
  });
  await gladys.connect();
  const calls = () => gladys.fake.requests.filter((r) => r.path === '/energy/calendar').length;
  assert.equal(calls(), 1);
  for (let i = 0; i < 14; i += 1) {
    current += MINUTE;
    await app.cycle();
  }
  assert.equal(calls(), 1);
  current += MINUTE;
  await app.cycle();
  assert.equal(calls(), 2);
  // The prices go on regardless (10:15).
  assert.equal(last(gladys, FEATURE.PRICE_NOW), 1.0099);
});

test('a first read that fails is tried again 5 minutes later', async () => {
  const world = await createWorld({ connect: false });
  world.api.down = true;
  await world.gladys.connect();
  assert.equal(world.api.count('prices'), 1);
  await runFor(world, 4);
  assert.equal(world.api.count('prices'), 1);
  world.api.down = false;
  await runFor(world, 1);
  assert.equal(world.api.count('prices'), 2);
  assert.equal(last(world.gladys, FEATURE.PRICE_NOW), 0.9852); // 10:05
});

test('"Refresh now" with nothing known yet asks again and says the endpoint is down', async () => {
  const world = await createWorld({ connect: false });
  world.api.down = true;
  await world.gladys.connect();
  const ack = await world.gladys.fake.action('refresh');
  assert.equal(ack.success, false);
  assert.equal(world.api.count('prices'), 2);
  assert.match(ack.error.fr, /injoignable/);
});
