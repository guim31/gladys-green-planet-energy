// -----------------------------------------------------------------------------
// The one device: the prices of Green Planet Energy's dynamic tariff.
//
// Its external id is built on the tariff ("oekostrom-flex"), the only identity
// the prices have. Feature keys are forever, like the ids built on them.
//
// Every feature is a read-only sensor. Prices use `currency/decimal` in euros
// (Gladys has no €/kWh unit: the name carries it); the times are `text/text`
// ("03:15", German time); the wind signal is a `counter-sensor/integer` in %
// (signed: below the day's average it is negative), and the surplus an
// `input/binary`, so a scene can use either with the core's own conditions.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { NAMES, pick, TEXT } from './i18n.js';
import { WIND_SURPLUS_PERCENT } from './market.js';
import { roundPrice } from './prices.js';
import { marketTime } from './time.js';

const DEVICE_TYPE = 'prices';
const TARIFF = 'oekostrom-flex';

export const FEATURE = {
  PRICE_NOW: 'price_now',
  PRICE_AVG_TODAY: 'price_avg_today',
  PRICE_MIN_TODAY: 'price_min_today',
  PRICE_MAX_TODAY: 'price_max_today',
  CHEAPEST_TIME_TODAY: 'cheapest_time_today',
  PRICE_AVG_TOMORROW: 'price_avg_tomorrow',
  PRICE_MIN_TOMORROW: 'price_min_tomorrow',
  PRICE_MAX_TOMORROW: 'price_max_tomorrow',
  CHEAPEST_TIME_TOMORROW: 'cheapest_time_tomorrow',
  WIND_SIGNAL: 'wind_signal',
  WIND_SURPLUS: 'wind_surplus',
};

// Display bounds only (the core never applies them): the price billed stays
// well under 2 €/kWh, and goes below zero only on a very negative exchange
// price.
const PRICE_BOUNDS = { min: -1, max: 2 };
// No wind is -100 %; twice the day's average is +100 %.
const WIND_BOUNDS = { min: -100, max: 1000 };
const BINARY_BOUNDS = { min: 0, max: 1 };
// text/text: min and max are NOT NULL in the core (422 on "Add to Gladys").
const TEXT_BOUNDS = { min: 0, max: 0 };

/** @param {object} gladys */
export function deviceIds(gladys) {
  return gladys.externalIds(DEVICE_TYPE, TARIFF);
}

/**
 * @param {object} gladys
 * @param {ReturnType<import('./config.js').normalizeConfig>} config
 */
export function buildDevice(gladys, config) {
  const ids = deviceIds(gladys);
  const names = NAMES[config.language] ?? NAMES.en;
  const base = (key) => ({
    name: names[key],
    external_id: ids.feature(key),
    read_only: true,
    has_feedback: false,
  });
  const price = (key) => ({
    ...base(key),
    category: DEVICE_FEATURE_CATEGORIES.CURRENCY,
    type: DEVICE_FEATURE_TYPES.CURRENCY.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.EURO,
    ...PRICE_BOUNDS,
    keep_history: true,
  });
  const text = (key) => ({
    ...base(key),
    category: DEVICE_FEATURE_CATEGORIES.TEXT,
    type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
    ...TEXT_BOUNDS,
    keep_history: false,
  });

  return {
    name: 'Green Planet Energy',
    external_id: ids.device,
    model: 'Ökostrom flex',
    // Polled once a minute by the core when it does (Gladys#3198: often not):
    // the container's own timer does the work, onPoll is the fallback.
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    features: [
      price(FEATURE.PRICE_NOW),
      price(FEATURE.PRICE_AVG_TODAY),
      price(FEATURE.PRICE_MIN_TODAY),
      price(FEATURE.PRICE_MAX_TODAY),
      text(FEATURE.CHEAPEST_TIME_TODAY),
      price(FEATURE.PRICE_AVG_TOMORROW),
      price(FEATURE.PRICE_MIN_TOMORROW),
      price(FEATURE.PRICE_MAX_TOMORROW),
      text(FEATURE.CHEAPEST_TIME_TOMORROW),
      {
        ...base(FEATURE.WIND_SIGNAL),
        category: DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR,
        type: DEVICE_FEATURE_TYPES.SENSOR.INTEGER,
        unit: DEVICE_FEATURE_UNITS.PERCENT,
        ...WIND_BOUNDS,
        keep_history: true,
      },
      {
        ...base(FEATURE.WIND_SURPLUS),
        category: DEVICE_FEATURE_CATEGORIES.INPUT,
        type: DEVICE_FEATURE_TYPES.SENSOR.BINARY,
        ...BINARY_BOUNDS,
        keep_history: true,
      },
    ],
  };
}

/**
 * The states of the device for a market snapshot. A value the snapshot does
 * not know (no price for the current quarter hour, no wind signal) is left
 * out: the feature keeps its last state rather than receiving a made-up one.
 * Tomorrow's figures stay those of the last publication until the next one;
 * only the cheapest time says "not published yet".
 * @param {object} gladys
 * @param {ReturnType<ReturnType<import('./market.js').createMarket>['snapshot']>} snapshot
 * @param {ReturnType<import('./config.js').normalizeConfig>} config
 */
export function buildStates(gladys, snapshot, config) {
  const ids = deviceIds(gladys);
  const states = [];
  const number = (key, value) =>
    states.push({ device_feature_external_id: ids.feature(key), state: value });
  const text = (key, value) =>
    states.push({ device_feature_external_id: ids.feature(key), text: value });

  if (snapshot.current) {
    number(FEATURE.PRICE_NOW, roundPrice(snapshot.current.price));
  }
  const today = snapshot.todaySummary;
  if (today) {
    number(FEATURE.PRICE_AVG_TODAY, roundPrice(today.average));
    number(FEATURE.PRICE_MIN_TODAY, roundPrice(today.min.price));
    number(FEATURE.PRICE_MAX_TODAY, roundPrice(today.max.price));
    text(FEATURE.CHEAPEST_TIME_TODAY, marketTime(today.min.start));
  }
  const tomorrow = snapshot.tomorrowSummary;
  if (tomorrow) {
    number(FEATURE.PRICE_AVG_TOMORROW, roundPrice(tomorrow.average));
    number(FEATURE.PRICE_MIN_TOMORROW, roundPrice(tomorrow.min.price));
    number(FEATURE.PRICE_MAX_TOMORROW, roundPrice(tomorrow.max.price));
    text(FEATURE.CHEAPEST_TIME_TOMORROW, marketTime(tomorrow.min.start));
  } else if (today) {
    text(FEATURE.CHEAPEST_TIME_TOMORROW, pick(TEXT.notPublished, config.language));
  }
  if (snapshot.wind !== null) {
    number(
      FEATURE.WIND_SIGNAL,
      Math.min(WIND_BOUNDS.max, Math.max(WIND_BOUNDS.min, Math.round(snapshot.wind))),
    );
    number(FEATURE.WIND_SURPLUS, snapshot.wind >= WIND_SURPLUS_PERCENT ? 1 : 0);
  }
  return states;
}
