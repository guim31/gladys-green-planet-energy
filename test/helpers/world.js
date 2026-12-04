// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys, a fake Green Planet Energy
// endpoint serving the real answers recorded on 4 December 2026, a settable
// clock and a temporary /data, with the integration wired on top through
// createApp — the very wiring index.js uses.
// -----------------------------------------------------------------------------

import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createApp } from '../../src/app.js';
import { CALENDAR_KEY } from '../../src/calendar.js';
import { METHODS } from '../../src/gpe.js';

// The integration logs its lifecycle; keep the test output readable
// (LOG_LEVEL is read on every log call). LOG_LEVEL=debug npm test shows them.
process.env.LOG_LEVEL ??= 'silent';

export const fixture = (name) =>
  JSON.parse(
    readFileSync(new URL(`../fixtures/green-planet-energy/${name}`, import.meta.url), 'utf8'),
  );

export const FIXTURES = {
  // 2 to 4 December 2026: yesterday, today and tomorrow around the 3rd.
  prices: fixture('prices-2026-12-02_04.json'),
  wind: fixture('wind-2026-12-03.json'),
};

/** 3 December 2026, 10:00 in Berlin (CET, UTC+1): the fixtures' middle day. */
export const DAY_TIME = '2026-12-03T09:00:00Z';

/**
 * A JSON-RPC answer keeping only the entries of the days `from` to `to`
 * (`DD.MM.YY` labels), like the real endpoint does with `von` / `bis`.
 * @param {object} body
 * @param {string} from YYYY-MM-DD
 * @param {string} to YYYY-MM-DD
 */
export function between(body, from, to) {
  const copy = structuredClone(body);
  const result = copy.result;
  const day = (label) => {
    const [, d, m, y] = label.match(/^(\d{2})\.(\d{2})\.(\d{2})/);
    return `20${y}-${m}-${d}`;
  };
  const inRange = (label) => day(label) >= from && day(label) <= to;
  const keep = result.datum.map(inRange);
  result.wert = result.wert.filter((_, i) => keep[i]);
  if (Array.isArray(result.wertBoersenpreis)) {
    result.wertBoersenpreis = result.wertBoersenpreis.filter((_, i) => keep[i]);
  }
  if (Array.isArray(result.datumVP)) {
    const keepVP = result.datumVP.map(inRange);
    result.wertVP = result.wertVP.filter((_, i) => keepVP[i]);
    result.datumVP = result.datumVP.filter((_, i) => keepVP[i]);
  }
  result.datum = result.datum.filter((_, i) => keep[i]);
  return copy;
}

/**
 * A fake Green Planet Energy endpoint. `answers.prices` / `answers.wind` are
 * a JSON-RPC body (filtered by `von` / `bis`), a function `(params) => body`,
 * or `{ status, body }`; `down` makes every request fail like an unreachable
 * host.
 */
export function createFakeApi(answers = {}) {
  const api = {
    answers: { prices: FIXTURES.prices, wind: FIXTURES.wind, ...answers },
    down: false,
    requests: [],
    async fetch(url, init) {
      const request = JSON.parse(init.body);
      api.requests.push({ url: String(url), init, body: request });
      if (api.down) {
        throw new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } });
      }
      const kind = request.method === METHODS.WIND ? 'wind' : 'prices';
      let answer = api.answers[kind];
      if (typeof answer === 'function') {
        answer = answer(request.params);
      }
      let status = 200;
      let body;
      if (answer && typeof answer.status === 'number') {
        ({ status, body } = answer);
      } else if (answer?.result?.datum) {
        body = between(answer, request.params.von, request.params.bis);
      } else {
        body = answer;
      }
      return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    },
    count(kind = 'prices') {
      const method = kind === 'wind' ? METHODS.WIND : METHODS.PRICES;
      return api.requests.filter((r) => r.body.method === method).length;
    },
  };
  return api;
}

/** A clock the test moves by hand. */
export function createClock(iso = DAY_TIME) {
  let current = new Date(iso).getTime();
  return {
    now: () => current,
    set(next) {
      current = new Date(next).getTime();
    },
    advance(ms) {
      current += ms;
    },
  };
}

/** The fake Gladys, with the calendar the manifest declares. */
export function createGladys(config = {}) {
  return createFakeGladys({ config, energyCalendars: { [CALENDAR_KEY]: [] } });
}

/**
 * @param {object} [options]
 * @param {object} [options.config] raw integration config
 * @param {boolean} [options.created] the user already added the device
 * @param {object} [options.answers] see createFakeApi
 * @param {string} [options.at] the clock, ISO
 * @param {boolean} [options.connect]
 * @param {string} [options.dataDir]
 */
export async function createWorld({
  config = {},
  created = true,
  answers,
  at = DAY_TIME,
  connect = true,
  dataDir = mkdtempSync(join(tmpdir(), 'gladys-green-planet-energy-')),
} = {}) {
  const api = createFakeApi(answers);
  const clock = createClock(at);
  const gladys = createGladys(config);
  const app = createApp(gladys, { fetch: api.fetch, now: clock.now, timers: false, dataDir });
  const world = { gladys, api, clock, app, dataDir };
  if (created) {
    // The device as the user added it, before the integration connects.
    const { buildDevice } = await import('../../src/device.js');
    const { normalizeConfig } = await import('../../src/config.js');
    gladys.fake.devices = [buildDevice(gladys, normalizeConfig(config))];
  }
  if (connect) {
    await gladys.connect();
  }
  return world;
}

/** External id of a feature of the device. */
export const featureId = (gladys, key) =>
  gladys.externalIds('prices', 'oekostrom-flex').feature(key);

/** The last state of a feature: a number, or the text of a text feature. */
export function last(gladys, key) {
  const id = featureId(gladys, key);
  const states = gladys.fake.states.filter((s) => s.device_feature_external_id === id);
  const state = states.at(-1);
  return state === undefined ? undefined : (state.text ?? state.state);
}
