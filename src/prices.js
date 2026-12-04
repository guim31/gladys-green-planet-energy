// -----------------------------------------------------------------------------
// Pure computations on slots `{ start: Date, end: Date, price: number }`
// sorted by start: no I/O, no clock, everything the device, the widget and the
// scene triggers read comes from here.
// -----------------------------------------------------------------------------

import { marketDay } from './time.js';

/**
 * The slot running at `at`.
 * @template {{ start: Date, end: Date }} T
 * @param {T[]} slots
 * @param {Date} at
 * @returns {T | null}
 */
export function slotAt(slots, at) {
  return slots.find((slot) => slot.start <= at && at < slot.end) ?? null;
}

/**
 * The slot ending when `slot` starts.
 * @param {Array} slots
 * @param {{ start: Date }} slot
 */
export function slotBefore(slots, slot) {
  return slots.find((candidate) => candidate.end.getTime() === slot.start.getTime()) ?? null;
}

/**
 * The slots of one market day (92, 96 or 100 quarter hours).
 * @param {Array} slots
 * @param {string} day `YYYY-MM-DD`
 */
export function slotsOfDay(slots, day) {
  return slots.filter((slot) => marketDay(slot.start) === day);
}

/**
 * Average, cheapest and most expensive slot. On a tie the earliest slot wins:
 * the one a scene can still use.
 * @param {Array} slots
 * @returns {{ average: number, min: object, max: object } | null}
 */
export function summarize(slots) {
  if (slots.length === 0) {
    return null;
  }
  let min = slots[0];
  let max = slots[0];
  let sum = 0;
  for (const slot of slots) {
    sum += slot.price;
    if (slot.price < min.price) {
      min = slot;
    }
    if (slot.price > max.price) {
      max = slot;
    }
  }
  return { average: sum / slots.length, min, max };
}

/**
 * The cheapest run of `count` consecutive slots (no gap between them).
 * On a tie the earliest run wins.
 * @param {Array} slots
 * @param {number} count
 * @returns {{ start: Date, end: Date, average: number } | null}
 */
export function cheapestWindow(slots, count) {
  let best = null;
  for (let first = 0; first + count <= slots.length; first += 1) {
    const run = slots.slice(first, first + count);
    const contiguous = run.every(
      (slot, index) => index === 0 || slot.start.getTime() === run[index - 1].end.getTime(),
    );
    if (!contiguous) {
      continue;
    }
    const average = run.reduce((sum, slot) => sum + slot.price, 0) / count;
    // A margin against floating-point noise: equal averages keep the earliest.
    if (best === null || average < best.average - 1e-9) {
      best = { start: run[0].start, end: run[count - 1].end, average };
    }
  }
  return best;
}

/**
 * Round a price for publication: 4 decimals of a euro, the hundredth of a
 * cent Green Planet Energy publishes.
 * @param {number} value
 */
export function roundPrice(value) {
  return Math.round(value * 1e4) / 1e4;
}
