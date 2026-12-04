// -----------------------------------------------------------------------------
// The market clock.
//
// Green Planet Energy prices the German day-ahead market and writes its dates
// in German local time ("04.12.26, 09:45 Uhr"): a "day" is a calendar day of
// Europe/Berlin, whatever the timezone of the Gladys host (the supervisor
// injects TZ, but a Gladys set to UTC must not shift the cheapest quarter
// hour by one or two hours). Every time shown to the user (the cheapest slot,
// the scene variables) is in this clock too, the one of the supplier's portal
// and contract.
// -----------------------------------------------------------------------------

export const MARKET_TIMEZONE = 'Europe/Berlin';

export const QUARTER_MS = 15 * 60 * 1000;

const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: MARKET_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/**
 * @param {Date} date
 * @returns {{ year: string, month: string, day: string, hour: string, minute: string }}
 */
function parts(date) {
  const found = {};
  for (const { type, value } of formatter.formatToParts(date)) {
    found[type] = value;
  }
  return found;
}

/**
 * The market day of an instant, `YYYY-MM-DD`.
 * @param {Date} date
 */
export function marketDay(date) {
  const { year, month, day } = parts(date);
  return `${year}-${month}-${day}`;
}

/**
 * The market day `offset` days after `day` (calendar arithmetic: no DST
 * pitfall).
 * @param {string} day `YYYY-MM-DD`
 * @param {number} [offset] days to add, 1 by default
 */
export function addDays(day, offset = 1) {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date + offset)).toISOString().slice(0, 10);
}

/**
 * The market clock time of an instant, `HH:MM`.
 * @param {Date} date
 */
export function marketTime(date) {
  const { hour, minute } = parts(date);
  return `${hour}:${minute}`;
}

/**
 * Offset of the market clock from UTC at an instant, in ms (+1 h in winter,
 * +2 h in summer).
 * @param {Date} date
 */
function offsetAt(date) {
  const { year, month, day, hour, minute } = parts(date);
  const asUtc = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
  );
  return asUtc - Math.floor(date.getTime() / 60000) * 60000;
}

/**
 * The instant a market day begins (local midnight).
 * @param {string} day `YYYY-MM-DD`
 */
export function dayStart(day) {
  const [year, month, date] = day.split('-').map(Number);
  const naive = Date.UTC(year, month - 1, date);
  // Midnight is never inside a German clock change (they happen at 02:00 /
  // 03:00): the offset a few hours before is the one at midnight.
  return new Date(naive - offsetAt(new Date(naive - 3 * 60 * 60 * 1000)));
}

/**
 * The number of quarter hours of a market day: 96, 92 on the last Sunday of
 * March, 100 on the last Sunday of October.
 * @param {string} day `YYYY-MM-DD`
 */
export function quartersOfDay(day) {
  return Math.round((dayStart(addDays(day)) - dayStart(day)) / QUARTER_MS);
}

/**
 * Whether `day` is a valid calendar date `YYYY-MM-DD`.
 * @param {string} day
 */
export function isDay(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    return false;
  }
  const time = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === day;
}
