// -----------------------------------------------------------------------------
// The Green Planet Energy client, on real answers recorded on 4 December 2026
// (test/fixtures/green-planet-energy): the request, the parsing (German local
// time, both clock changes of 2026), and every failure shape the endpoint has.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  API_URL,
  call,
  fetchPrices,
  fetchWind,
  GpeError,
  METHODS,
  parseLabel,
  parsePrices,
  parseWind,
} from '../src/gpe.js';
import { createFakeApi, fixture } from './helpers/world.js';

const quarter = 15 * 60 * 1000;

/** Every slot follows the previous one, without gap or overlap. */
function assertContiguous(slots) {
  for (let i = 1; i < slots.length; i += 1) {
    assert.equal(slots[i].start.getTime(), slots[i - 1].end.getTime(), `gap at ${i}`);
    assert.equal(slots[i].end - slots[i].start, quarter);
  }
}

test('the request is the one of the customer portal', async () => {
  const api = createFakeApi();
  const slots = await fetchPrices({ from: '2026-12-02', to: '2026-12-04', fetch: api.fetch });
  assert.equal(slots.length, 288);
  const [request] = api.requests;
  assert.equal(request.url, API_URL);
  assert.equal(request.init.method, 'POST');
  assert.equal(request.init.headers['Content-Type'], 'application/json');
  assert.match(request.init.headers['User-Agent'], /^gladys-green-planet-energy/);
  assert.deepEqual(request.body, {
    jsonrpc: '2.0',
    method: METHODS.PRICES,
    params: {
      von: '2026-12-02',
      bis: '2026-12-04',
      aggregatsZeitraum: '',
      aggregatsTyp: '',
      source: 'Portal',
    },
    id: 1,
  });
});

test('a winter day: 96 quarter hours from midnight in Berlin, prices in €/kWh', () => {
  const slots = parsePrices(fixture('prices-2026-12-02_04.json').result);
  assert.equal(slots.length, 3 * 96);
  assertContiguous(slots);
  assert.equal(slots[0].start.toISOString(), '2026-12-01T23:00:00.000Z');
  // "58.29" ct/kWh, 04.12.26 00:00 → 0.5829 €/kWh, no binary noise.
  const fourth = slots.find((s) => s.start.toISOString() === '2026-12-03T23:00:00.000Z');
  assert.equal(fourth.price, 0.5829);
});

test('the day the clocks go back: 100 quarter hours, read by position', () => {
  // The real labels of 25 October 2026 are wrong (01:45 missing, 02:45 three
  // times): the integration must not lose nor shift a quarter hour.
  const raw = fixture('prices-2026-10-24_26-dst-autumn.json').result;
  assert.equal(raw.datum.filter((d) => d.startsWith('25.10.26, 02:45')).length, 3);
  const slots = parsePrices(raw);
  assert.equal(slots.length, 96 + 100 + 96);
  assertContiguous(slots);
  const day = slots.filter(
    (s) =>
      s.start >= new Date('2026-10-24T22:00:00Z') && s.start < new Date('2026-10-25T23:00:00Z'),
  );
  assert.equal(day.length, 100);
  assert.equal(slots.at(-1).end.toISOString(), '2026-10-26T23:00:00.000Z');
});

test('the day the clocks go forward: 92 quarter hours', () => {
  const slots = parsePrices(fixture('prices-2026-03-28_30-dst-spring.json').result);
  assert.equal(slots.length, 96 + 92 + 96);
  assertContiguous(slots);
  assert.equal(slots[0].start.toISOString(), '2026-03-27T23:00:00.000Z');
  assert.equal(slots.at(-1).end.toISOString(), '2026-03-30T22:00:00.000Z');
});

test('an incomplete day falls back on the labels, and skips what it cannot read', () => {
  const result = {
    datum: ['03.12.26, 10:00 Uhr', '03.12.26, 10:15 Uhr', 'garbage', '03.12.26, 10:15 Uhr'],
    wert: ['50.00', '51,5', '1', '9'],
  };
  const slots = parsePrices(result);
  assert.deepEqual(
    slots.map((s) => [s.start.toISOString(), s.price]),
    [
      ['2026-12-03T09:00:00.000Z', 0.5],
      ['2026-12-03T09:15:00.000Z', 0.515],
    ],
  );
  assert.throws(() => parsePrices({ datum: ['03.12.26, 10:00 Uhr'], wert: [] }), GpeError);
});

test('the wind signal: hours listed twice keep their last value, like the portal', () => {
  const raw = fixture('wind-2026-12-03.json').result;
  assert.equal(raw.datum.length, 120);
  const slots = parseWind(raw);
  assert.equal(slots.length, 96);
  assertContiguous(slots);
  const duplicates = raw.datum
    .map((label, index) => [label, raw.wert[index]])
    .filter(([label]) => label === '03.12.26 00:00');
  assert.equal(duplicates.length, 2);
  assert.equal(slots[0].value, Number(duplicates[1][1]));
});

test('labels: both formats, and nothing invalid', () => {
  assert.deepEqual(parseLabel('04.12.26, 09:45 Uhr'), { day: '2026-12-04', minutes: 585 });
  assert.deepEqual(parseLabel('04.12.26 09:45'), { day: '2026-12-04', minutes: 585 });
  for (const bad of ['31.02.26, 10:00 Uhr', '04.12.26, 24:00 Uhr', '04.12.26, 09:40 Uhr', 7]) {
    assert.equal(parseLabel(bad), null, String(bad));
  }
});

test('a day not published yet is simply absent', async () => {
  const api = createFakeApi();
  const slots = await fetchPrices({ from: '2027-01-03', to: '2027-01-04', fetch: api.fetch });
  assert.deepEqual(slots, []);
});

test('every failure shape becomes a GpeError, without the address', async () => {
  const cases = [
    [{ prices: fixture('error-bad-date.json') }, 'api', /error -24: falsches Format/],
    [{ prices: fixture('error-method.json') }, 'api', /refused the request \(Method not found\)/],
    [{ prices: { status: 503, body: {} } }, 'http', /HTTP 503/],
    [
      { prices: { status: 200, body: { result: { errorCode: 3, errorText: 'x' } } } },
      'api',
      /3: x/,
    ],
    [{ prices: { status: 200, body: { result: { errorCode: 0 } } } }, 'format', /without data/],
    [{ prices: { status: 200, body: [] } }, 'format', /unexpected answer/],
  ];
  for (const [answers, kind, message] of cases) {
    const api = createFakeApi(answers);
    await assert.rejects(
      fetchPrices({ from: '2026-12-03', to: '2026-12-03', fetch: api.fetch }),
      (err) => err instanceof GpeError && err.kind === kind && message.test(err.message),
    );
  }
  const unreadable = async () => new Response('<html>', { status: 200 });
  await assert.rejects(call({ method: METHODS.PRICES, from: 'a', to: 'b', fetch: unreadable }), {
    kind: 'format',
  });
  const down = createFakeApi();
  down.down = true;
  await assert.rejects(fetchWind({ from: '2026-12-03', to: '2026-12-03', fetch: down.fetch }), {
    kind: 'network',
    message: 'Green Planet Energy unreachable (ENOTFOUND)',
  });
});
