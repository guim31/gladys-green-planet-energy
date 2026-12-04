// -----------------------------------------------------------------------------
// The energy calendar (manifest `energy_contracts`, Gladys 5.2+).
//
// The manifest declares a price calendar, `green-planet-energy-flex`
// (15 minutes, EUR, Europe/Berlin), and a contract template that reads it:
// the user creates an "Ökostrom flex" contract on their electricity meter in
// Gladys, and the core prices every half hour of consumption with the two
// quarter-hour prices published here (core spec, quarter evaluation). The
// integration only feeds the calendar; the core computes and shows the costs.
//
// Every known price (yesterday to tomorrow) is sent once, then again when it
// changes; everything again after a reconnection (the core upserts: an
// unchanged entry changes nothing). The price is the one billed per kWh,
// in €/kWh.
// -----------------------------------------------------------------------------

export const CALENDAR_KEY = 'green-planet-energy-flex';
export const TEMPLATE_KEY = 'green-planet-energy-oekostrom-flex';

// The core accepts up to 2,000 entries per call; three days are 300 at most.
const MAX_ENTRIES = 2000;
// What the memory keeps (the core purges by itself).
const KEEP_MS = 4 * 24 * 60 * 60 * 1000;

/**
 * @param {object} gladys GladysIntegration instance
 */
export function createCalendarFeed(gladys) {
  /** start (ms) → price sent */
  let sent = new Map();

  return {
    /** Forget what was sent: everything goes again (after a reconnection). */
    reset() {
      sent = new Map();
    },

    /**
     * Send the slots the core does not have yet.
     * @param {Array<{ start: Date, price: number }>} slots
     * @param {number} now ms
     * @returns {Promise<number>} entries sent
     * @throws when the core refuses them (they are sent again next time)
     */
    async publish(slots, now) {
      for (const start of sent.keys()) {
        if (start < now - KEEP_MS) {
          sent.delete(start);
        }
      }
      const fresh = slots.filter((slot) => sent.get(slot.start.getTime()) !== slot.price);
      for (let first = 0; first < fresh.length; first += MAX_ENTRIES) {
        const batch = fresh.slice(first, first + MAX_ENTRIES);
        await gladys.publishEnergyCalendar(
          CALENDAR_KEY,
          batch.map((slot) => ({
            starts_at: slot.start.toISOString(),
            price: slot.price,
            currency: 'EUR',
          })),
        );
        for (const slot of batch) {
          sent.set(slot.start.getTime(), slot.price);
        }
      }
      return fresh.length;
    },
  };
}
