// -----------------------------------------------------------------------------
// The prices the integration knows, and when to ask Green Planet Energy again.
//
// A free endpoint of the customer portal, no published quota: be gentle.
//   - the prices, from yesterday to tomorrow (yesterday for the energy
//     calendar: the meter data of the last hours arrives late; tomorrow as soon
//     as it is published, in the early afternoon): one request an hour at
//     most, failures included (prices are known a day ahead: an hour without
//     the endpoint changes nothing for the current price). The user's
//     "Refresh now" may ask sooner, not twice within 5 minutes;
//   - the wind signal of today (the endpoint answers for the current day
//     only): every 3 hours, and once more when a new day begins, so the
//     signal of yesterday evening does not stay on after midnight.
// An answer missing a day (a glitch, tomorrow not published) never erases the
// known prices of that day. A failed wind signal does not fail the refresh.
// -----------------------------------------------------------------------------

import { fetchPrices, fetchWind } from './gpe.js';
import { slotAt, slotBefore, slotsOfDay, summarize } from './prices.js';
import { addDays, marketDay } from './time.js';

const MINUTE = 60 * 1000;
export const REFRESH_MS = 60 * MINUTE;
export const WIND_REFRESH_MS = 3 * 60 * MINUTE;
export const MANUAL_MIN_MS = 5 * MINUTE;
const STARTUP_RETRY_MS = 5 * MINUTE;
// The minute timer ticks a few seconds after the minute: without this
// margin the hourly refresh would drift by a minute every hour.
const TICK_MARGIN_MS = 5000;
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
  let lastWindAttemptAt = null;
  let windError = null;

  function pricesDue(at) {
    if (lastAttemptAt === null) {
      return 'first refresh';
    }
    // Nothing known yet (the network was not up at start): retry sooner.
    const wait = lastSuccessAt === null ? STARTUP_RETRY_MS : REFRESH_MS;
    if (at - lastAttemptAt < wait - TICK_MARGIN_MS) {
      return null;
    }
    return lastSuccessAt === lastAttemptAt ? 'hourly refresh' : 'retry after a failure';
  }

  function windDue(at) {
    // Not while the endpoint fails: the prices retry first.
    if (lastSuccessAt === null || lastSuccessAt !== lastAttemptAt) {
      return null;
    }
    if (lastWindAttemptAt === null) {
      return 'first wind signal';
    }
    if (marketDay(new Date(lastWindAttemptAt)) !== marketDay(new Date(at))) {
      return 'wind signal of a new day';
    }
    return at - lastWindAttemptAt >= WIND_REFRESH_MS - TICK_MARGIN_MS ? 'wind refresh' : null;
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
      const at = now();
      return pricesDue(at) ?? windDue(at);
    },

    /**
     * Read the prices around today and the wind signal, those that are due.
     * @param {{ force?: boolean }} [options] the user's action: the prices
     *   are read unless they were less than 5 minutes ago
     * @throws {import('./gpe.js').GpeError} prices kept as they were
     */
    async refresh({ force = false } = {}) {
      const at = now();
      const today = marketDay(new Date(at));
      let changed = false;
      let windRead = false;
      const readPrices =
        pricesDue(at) !== null ||
        (force && (lastSuccessAt === null || at - lastAttemptAt >= MANUAL_MIN_MS));
      if (readPrices) {
        lastAttemptAt = at;
        const fresh = await fetchPrices({ from: addDays(today, -1), to: addDays(today), fetch });
        const merged = merge(prices, fresh, addDays(today, -1));
        changed = fingerprint(merged) !== fingerprint(prices);
        prices = merged;
        lastSuccessAt = at;
      }
      if (windDue(at) !== null) {
        lastWindAttemptAt = at;
        windRead = true;
        try {
          wind = await fetchWind({ from: today, to: today, fetch });
          windError = null;
        } catch (err) {
          // The last known signal of today stays; another day's would lie.
          wind = wind.filter((slot) => marketDay(slot.start) === today);
          windError = err;
        }
      }
      return { changed, pricesRead: readPrices, windRead };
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

/**
 * The fresh slots, plus the known ones (from `oldest` on) whose quarter hour
 * the answer does not carry: a day missing or cut short keeps what was known.
 */
function merge(known, fresh, oldest) {
  const freshStarts = new Set(fresh.map((slot) => slot.start.getTime()));
  const kept = known.filter(
    (slot) => marketDay(slot.start) >= oldest && !freshStarts.has(slot.start.getTime()),
  );
  return [...kept, ...fresh].sort((a, b) => a.start - b.start);
}

function fingerprint(slots) {
  return JSON.stringify(slots.map((slot) => [slot.start.getTime(), slot.price]));
}
