// -----------------------------------------------------------------------------
// Green Planet Energy public price endpoint (no account, no key).
//
//   POST https://mein.green-planet-energy.de/p2      (JSON-RPC 2.0)
//
// The endpoint behind the price chart of the customer portal ("Strompreise"
// of the dynamic tariff Ökostrom flex), and the one the Home Assistant
// integration `green_planet_energy` reads through the `greenplanet-energy-api`
// library (petschni, MIT). Two methods, same parameters
// `{ von, bis, aggregatsZeitraum: "", aggregatsTyp: "", source: "Portal" }`,
// `von` and `bis` being German calendar days `YYYY-MM-DD`, both included:
//
//   getVerbrauchspreisUndWindsignal
//     datum[]             "04.12.26, 09:45 Uhr", one per quarter hour, German
//                         local time
//     wert[]              the price billed per kWh ("Abrechnungspreis"),
//                         ct/kWh, a decimal string ("105.86")
//     wertBoersenpreis[]  the exchange (EPEX day-ahead) share of it
//     festerArbeitspreis  the fixed share added to the exchange price
//     datumVP/wertVP      the "wind price signal" curve of the portal
//     aktuell             the price now, whatever the range asked
//   getPrognoseWindsignal
//     datum[]             "04.12.26 09:45", hours listed twice
//     wert[]              how far the production of Green Planet Energy's own
//                         wind farms is from the day's average, in %
//                         (≥ +20 % is a surplus, says the portal)
//
// Failures come in three shapes: an HTTP error; a JSON-RPC `error` (unknown
// method); a `result` carrying `errorCode` ≠ 0 or a bare `code` with a
// `debugMessage` (a malformed date). A day not published yet is simply
// absent from the arrays.
//
// Known quirk (real answer of 25 October 2026, the day the clocks go back):
// the 100 labels of that day are wrong (01:45 missing, 02:45 three times)
// while the 100 prices are right. A day carrying exactly its number of
// quarter hours is therefore read by position from local midnight; the labels
// are only used for an incomplete day.
// -----------------------------------------------------------------------------

import { addDays, dayStart, isDay, QUARTER_MS, quartersOfDay } from './time.js';

export const API_URL = 'https://mein.green-planet-energy.de/p2';

export const METHODS = {
  PRICES: 'getVerbrauchspreisUndWindsignal',
  WIND: 'getPrognoseWindsignal',
};

const USER_AGENT =
  'gladys-green-planet-energy (+https://github.com/guim31/gladys-green-planet-energy)';

/** A failed request, with what the user can be told about it. */
export class GpeError extends Error {
  /**
   * @param {string} message
   * @param {{ kind: 'network' | 'http' | 'api' | 'format', status?: number }} details
   */
  constructor(message, { kind, status }) {
    super(message);
    this.name = 'GpeError';
    this.kind = kind;
    this.status = status;
  }
}

/**
 * One JSON-RPC call; resolves the `result` object.
 * @param {object} options
 * @param {string} options.method
 * @param {string} options.from `YYYY-MM-DD`
 * @param {string} options.to `YYYY-MM-DD`, included
 * @param {typeof fetch} [options.fetch]
 * @param {number} [options.timeoutMs]
 */
export async function call({ method, from, to, fetch = globalThis.fetch, timeoutMs = 20000 }) {
  let response;
  try {
    response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method,
        params: { von: from, bis: to, aggregatsZeitraum: '', aggregatsTyp: '', source: 'Portal' },
        id: 1,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const reason = err?.name === 'TimeoutError' ? 'timeout' : (err?.cause?.code ?? err?.message);
    throw new GpeError(`Green Planet Energy unreachable (${reason})`, { kind: 'network' });
  }
  if (!response.ok) {
    throw new GpeError(`Green Planet Energy answered HTTP ${response.status}`, {
      kind: 'http',
      status: response.status,
    });
  }
  let body;
  try {
    body = await response.json();
  } catch {
    throw new GpeError('Green Planet Energy sent an unreadable answer', { kind: 'format' });
  }
  if (body?.error) {
    throw new GpeError(
      `Green Planet Energy refused the request (${body.error.message ?? 'error'})`,
      {
        kind: 'api',
      },
    );
  }
  const result = body?.result;
  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new GpeError('Green Planet Energy sent an unexpected answer', { kind: 'format' });
  }
  if ((result.errorCode !== undefined && result.errorCode !== 0) || result.code !== undefined) {
    const text = result.errorText || result.debugMessage || 'unknown error';
    throw new GpeError(`Green Planet Energy error ${result.errorCode ?? result.code}: ${text}`, {
      kind: 'api',
    });
  }
  if (!Array.isArray(result.datum) || !Array.isArray(result.wert)) {
    throw new GpeError('Green Planet Energy sent an answer without data', { kind: 'format' });
  }
  return result;
}

/**
 * The prices of the days `from` to `to`.
 * @param {object} options see `call`
 * @returns {Promise<Array<{ start: Date, end: Date, price: number }>>} € per kWh, sorted
 */
export async function fetchPrices(options) {
  return parsePrices(await call({ ...options, method: METHODS.PRICES }));
}

/**
 * The wind signal of the days `from` to `to`.
 * @param {object} options see `call`
 * @returns {Promise<Array<{ start: Date, end: Date, value: number }>>} %, sorted
 */
export async function fetchWind(options) {
  return parseWind(await call({ ...options, method: METHODS.WIND }));
}

/**
 * Turn a price answer into sorted quarter-hour slots, in € per kWh.
 * @param {{ datum: string[], wert: string[] }} result
 */
export function parsePrices(result) {
  if (result.datum.length !== result.wert.length) {
    throw new GpeError('Green Planet Energy sent dates and prices that do not match', {
      kind: 'format',
    });
  }
  // Group by German day, in the order of the answer.
  const days = new Map();
  result.datum.forEach((label, index) => {
    const parsed = parseLabel(label);
    const cents = parseNumber(result.wert[index]);
    if (!parsed || cents === null) {
      return;
    }
    if (!days.has(parsed.day)) {
      days.set(parsed.day, []);
    }
    // ct → €, without the binary noise of a division (58.29 → 0.5829).
    days.get(parsed.day).push({ ...parsed, price: Math.round(cents * 1e4) / 1e6 });
  });

  const slots = [];
  for (const [day, entries] of days) {
    const midnight = dayStart(day).getTime();
    if (entries.length === quartersOfDay(day) && entries[0].minutes === 0) {
      // Complete day: by position (see the quirk in the header).
      entries.forEach((entry, index) => {
        const start = midnight + index * QUARTER_MS;
        slots.push({
          start: new Date(start),
          end: new Date(start + QUARTER_MS),
          price: entry.price,
        });
      });
      continue;
    }
    const seen = new Set();
    for (const entry of entries) {
      const start = localInstant(day, entry.minutes);
      if (start === null || seen.has(start)) {
        continue;
      }
      seen.add(start);
      slots.push({ start: new Date(start), end: new Date(start + QUARTER_MS), price: entry.price });
    }
  }
  return slots.sort((a, b) => a.start - b.start);
}

/**
 * Turn a wind signal answer into sorted quarter-hour slots, in %. A label
 * listed twice keeps its last value, like the portal's chart does.
 * @param {{ datum: string[], wert: string[] }} result
 */
export function parseWind(result) {
  const byStart = new Map();
  result.datum.forEach((label, index) => {
    const parsed = parseLabel(label);
    const value = parseNumber(result.wert[index]);
    if (!parsed || value === null) {
      return;
    }
    const start = localInstant(parsed.day, parsed.minutes);
    if (start !== null) {
      byStart.set(start, value);
    }
  });
  return [...byStart.entries()]
    .sort(([a], [b]) => a - b)
    .map(([start, value]) => ({
      start: new Date(start),
      end: new Date(start + QUARTER_MS),
      value,
    }));
}

/**
 * "04.12.26, 09:45 Uhr" or "04.12.26 09:45" → { day: "2026-12-04", minutes: 585 }.
 * @param {unknown} label
 */
export function parseLabel(label) {
  if (typeof label !== 'string') {
    return null;
  }
  const match = label.match(/^(\d{2})\.(\d{2})\.(\d{2}),? (\d{2}):(\d{2})(?: Uhr)?$/);
  if (!match) {
    return null;
  }
  const [, date, month, year, hour, minute] = match;
  const day = `20${year}-${month}-${date}`;
  const minutes = Number(hour) * 60 + Number(minute);
  if (!isDay(day) || Number(hour) > 23 || Number(minute) > 59 || minutes % 15 !== 0) {
    return null;
  }
  return { day, minutes };
}

/** "58.29" or "105,86" → a finite number, or null. */
function parseNumber(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== 'string' || value.trim() === '') {
    return null;
  }
  const number = Number(value.replace(',', '.'));
  return Number.isFinite(number) ? number : null;
}

/**
 * The instant of a German local time, in ms: midnight plus the minutes, with
 * the offset of that local time (the first one of an hour that happens twice).
 * Null for a local time that does not exist (02:xx on the last Sunday of
 * March).
 * @param {string} day
 * @param {number} minutes since local midnight
 */
function localInstant(day, minutes) {
  const midnight = dayStart(day).getTime();
  const next = dayStart(addDays(day)).getTime();
  const length = (next - midnight) / 60000;
  if (length === 24 * 60) {
    return midnight + minutes * 60000;
  }
  // German clocks move at 02:00 (spring forward) and 03:00 (back to 02:00).
  const changeAt = 2 * 60;
  if (length < 24 * 60) {
    // Spring: 02:00 to 02:59 do not exist, after 03:00 one hour less.
    if (minutes >= changeAt && minutes < changeAt + 60) {
      return null;
    }
    return midnight + (minutes >= changeAt + 60 ? minutes - 60 : minutes) * 60000;
  }
  // Autumn: 02:00 to 02:59 happen twice; after 03:00 one hour more.
  return midnight + (minutes >= changeAt + 60 ? minutes + 60 : minutes) * 60000;
}
