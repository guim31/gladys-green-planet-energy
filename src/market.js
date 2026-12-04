// -----------------------------------------------------------------------------
// The prices the integration knows, and when to ask Green Planet Energy again.
//
// One refresh an hour at most (a free endpoint of the customer portal, no
// published quota: be gentle), each one reading
//   - the prices from yesterday to tomorrow (yesterday for the energy
//     calendar: the meter data of the last hours arrives late; tomorrow as soon
//     as it is published, in the early afternoon);
//   - the wind signal of today.
// After a failure: again after 15, 30 then 60 minutes. The data of the last
// successful refresh stays in use meanwhile: prices are known a day ahead,
// an hour without the endpoint changes nothing for the current price.
// A failed wind signal does not fail the refresh: the prices matter more.
// -----------------------------------------------------------------------------

import { fetchPrices, fetchWind } from './gpe.js';
import { slotAt, slotBefore, slotsOfDay, summarize } from './prices.js';
import { addDays, marketDay } from './time.js';

const MINUTE = 60 * 1000;
export const REFRESH_MS = 60 * MINUTE;
const FAILURE_BACKOFF_MS = [15, 30, 60].map((minutes) => minutes * MINUTE);
// The portal calls a production 20 % above the day's average a surplus.
export const WIND_SURPLUS_PERCENT = 20;

/**
 * @param {object} [options]
 * @param {typeof fetch} [options.fetch]
 * @param {() => number} [options.now]
 */
export function createMarket({ fetch = globalThis.fetch, now = () => Date.now() } = {}) {
  let prices = [];
  let wind = [];
  let lastSuccessAt = null;
  let lastAttemptAt = null;
  let failures = 0;
  let windError = null;

  function dueReason(at) {
    if (lastAttemptAt !== null && failures > 0) {
      const wait = FAILURE_BACKOFF_MS[Math.min(failures, FAILURE_BACKOFF_MS.length) - 1];
      return at - lastAttemptAt >= wait ? 'retry after a failure' : null;
    }
    if (lastSuccessAt === null) {
      return 'first refresh';
    }
    if (at - lastSuccessAt >= REFRESH_MS) {
      return 'hourly refresh';
    }
    return null;
  }

  return {
    get lastSuccessAt() {
      return lastSuccessAt;
    },
    /** All the known price slots, yesterday to tomorrow. */
    get prices() {
      return prices;
    },
    /** Why the last wind signal read failed, or null. */
    get windError() {
      return windError;
    },

    /** @returns {string | null} why a refresh is due now, or null */
    dueReason() {
      return dueReason(now());
    },

    /**
     * Read the prices around today, then the wind signal.
     * @throws {import('./gpe.js').GpeError} prices kept as they were
     */
    async refresh() {
      const at = now();
      lastAttemptAt = at;
      const today = marketDay(new Date(at));
      let fresh;
      try {
        fresh = await fetchPrices({ from: addDays(today, -1), to: addDays(today), fetch });
      } catch (err) {
        failures += 1;
        throw err;
      }
      const changed = fingerprint(fresh) !== fingerprint(prices);
      prices = fresh;
      lastSuccessAt = at;
      failures = 0;
      try {
        wind = await fetchWind({ from: today, to: today, fetch });
        windError = null;
      } catch (err) {
        // The last known signal of today stays; another day's would lie.
        wind = wind.filter((slot) => marketDay(slot.start) === today);
        windError = err;
      }
      return { changed };
    },

    /**
     * Everything the device, the widget and the triggers show, at `at`.
     * @param {Date} [at]
     */
    snapshot(at = new Date(now())) {
      const today = marketDay(at);
      const todaySlots = slotsOfDay(prices, today);
      const tomorrowSlots = slotsOfDay(prices, addDays(today));
      const current = slotAt(prices, at);
      const windSlot = slotAt(wind, at);
      return {
        at,
        today,
        current,
        previous: current ? slotBefore(prices, current) : null,
        todaySlots,
        todaySummary: summarize(todaySlots),
        tomorrowSlots,
        tomorrowSummary: summarize(tomorrowSlots),
        wind: windSlot ? windSlot.value : null,
      };
    },
  };
}

function fingerprint(slots) {
  return JSON.stringify(slots.map((slot) => [slot.start.getTime(), slot.price]));
}
