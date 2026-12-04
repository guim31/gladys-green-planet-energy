// -----------------------------------------------------------------------------
// Read the real Green Planet Energy prices and wind signal, read-only, through
// the client the integration uses — to run from a machine that has the
// network:
//
//   node scripts/probe.mjs [YYYY-MM-DD]
//
// No account, no key, nothing sensitive: public prices. Exits with 1 when a
// request fails or when the day has no price.
// -----------------------------------------------------------------------------

import { fetchPrices, fetchWind } from '../src/gpe.js';
import { slotAt, slotsOfDay, summarize } from '../src/prices.js';
import { addDays, marketDay, marketTime, quartersOfDay } from '../src/time.js';

const today = process.argv[2] ?? marketDay(new Date());
let failed = false;

try {
  const started = Date.now();
  const slots = await fetchPrices({ from: addDays(today, -1), to: addDays(today) });
  console.log(`prices (${Date.now() - started} ms), ${addDays(today, -1)} to ${addDays(today)}`);
  for (const day of [addDays(today, -1), today, addDays(today)]) {
    const daySlots = slotsOfDay(slots, day);
    const summary = summarize(daySlots);
    console.log(
      `  ${day}: ${daySlots.length}/${quartersOfDay(day)} quarter hours` +
        (summary
          ? `, avg ${summary.average.toFixed(4)}, min ${summary.min.price} at ${marketTime(summary.min.start)}, max ${summary.max.price} at ${marketTime(summary.max.start)} €/kWh`
          : ''),
    );
  }
  const current = slotAt(slots, new Date());
  console.log(
    `  now: ${current ? `${current.price} €/kWh since ${marketTime(current.start)}` : '-'}`,
  );
  if (slotsOfDay(slots, today).length === 0) {
    failed = true;
  }
} catch (err) {
  console.error(`prices: ${err.message}`);
  failed = true;
}

try {
  const wind = await fetchWind({ from: today, to: today });
  const now = slotAt(wind, new Date());
  console.log(`wind: ${wind.length} quarter hours, now ${now ? `${now.value} %` : '-'}`);
} catch (err) {
  console.error(`wind: ${err.message}`);
  failed = true;
}

process.exit(failed ? 1 : 0);
