// -----------------------------------------------------------------------------
// Scene triggers (manifest `scene_triggers`, Gladys 5.1+), checked when a
// quarter hour begins.
//
//   cheapest_window_started  the cheapest run of N consecutive minutes of the
//                            day begins (15 minutes = the cheapest quarter
//                            hour): to start a dishwasher once;
//   price_below_threshold    the price goes below a threshold: this quarter
//                            hour is under it, the one before was not.
//
// The core filters scene events on equality and membership only, so the
// scene author picks N (or the threshold) in a required select, and the
// integration fires one event per value that matches: when the price goes
// from 0.32 to 0.18 €/kWh, `price_below_threshold` goes out with threshold
// "0.30", "0.25" and "0.20". A scene listening for "below 0.25" runs once,
// at the crossing — what the device state alone cannot say: "Current price
// < 0.25" in a scene condition holds for every quarter hour under it.
// At most 8 + 31 events a quarter hour, far from the 300 per minute of the
// core.
// -----------------------------------------------------------------------------

import { cheapestWindow, roundPrice } from './prices.js';
import { marketTime } from './time.js';

export const TRIGGER = {
  CHEAPEST_WINDOW: 'cheapest_window_started',
  PRICE_BELOW: 'price_below_threshold',
};

/** The durations (minutes) the scene author can pick, as in the manifest. */
export const WINDOW_MINUTES = [15, 30, 60, 120, 180, 240, 360, 480];
/** The thresholds (€/kWh) the scene author can pick, as in the manifest. */
export const THRESHOLDS = Array.from({ length: 31 }, (_, index) => (index * 0.05).toFixed(2));

/**
 * The scene events to fire when `slot` begins.
 * @param {object} options
 * @param {Array} options.daySlots the slots of the market day of `slot`
 * @param {{ start: Date, end: Date, price: number }} options.slot
 * @param {{ price: number } | null} options.previous the slot before, if known
 * @param {Array} options.slots every known slot, to tell how long a price
 *   stays under the threshold
 * @returns {Array<{ key: string, id: string, data: object }>}
 */
export function eventsForSlot({ daySlots, slot, previous, slots }) {
  if (!daySlots.includes(slot)) {
    return [];
  }
  const events = [];

  for (const minutes of WINDOW_MINUTES) {
    const window = cheapestWindow(daySlots, minutes / 15);
    if (window && window.start.getTime() === slot.start.getTime()) {
      events.push({
        key: TRIGGER.CHEAPEST_WINDOW,
        id: `${TRIGGER.CHEAPEST_WINDOW}:${minutes}`,
        data: {
          duration: String(minutes),
          average_price: roundPrice(window.average),
          start_time: marketTime(window.start),
          end_time: marketTime(window.end),
        },
      });
    }
  }

  if (previous) {
    for (const threshold of THRESHOLDS) {
      const limit = Number(threshold);
      if (slot.price < limit && previous.price >= limit) {
        events.push({
          key: TRIGGER.PRICE_BELOW,
          id: `${TRIGGER.PRICE_BELOW}:${threshold}`,
          data: {
            threshold,
            price: roundPrice(slot.price),
            start_time: marketTime(slot.start),
            end_time: marketTime(runEnd(slots, slot, limit)),
          },
        });
      }
    }
  }
  return events;
}

/** When the run of known slots under `limit` starting with `slot` ends. */
function runEnd(slots, slot, limit) {
  let end = slot.end;
  for (const candidate of slots) {
    if (candidate.start < slot.end) {
      continue;
    }
    if (candidate.start.getTime() !== end.getTime() || candidate.price >= limit) {
      break;
    }
    end = candidate.end;
  }
  return end;
}
