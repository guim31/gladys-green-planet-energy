// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`, Gladys 5.1+): the price curve of the
// day.
//
// Inline values, not device-bound tiles: the widget works before the device is
// added, and an inline tile shows "€/kWh" where a device tile could only say
// "€". Layout, within the core budget (8 components, 2 texts, 6 tiles, one
// status):
//   caption   what the price is
//   tiles     now, today's average, the wind signal
//   chart     today (and tomorrow once published): a step line, a price holds
//             for its quarter hour; minimum and maximum marked, "now" drawn
//             by the core
//   status    cheapest time today and tomorrow, tomorrow's average, wind
// Two settings hide the optional blocks: tomorrow, and the wind.
// -----------------------------------------------------------------------------

import { WIDGET_CHART_TYPES, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { pick, TEXT } from './i18n.js';
import { WIND_SURPLUS_PERCENT } from './market.js';
import { marketTime, QUARTER_MS } from './time.js';

export const WIDGET = { PRICES: 'prices' };
export const WIDGET_SETTINGS = ['show_tomorrow', 'show_wind'];

const round3 = (value) => Math.round(value * 1000) / 1000;

/**
 * @param {number} value
 * @param {string} language
 */
export function formatPrice(value, language) {
  return new Intl.NumberFormat(language, {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(value);
}

/** A boolean setting, on unless set to false. */
const isOn = (settings, key) => settings?.[key] !== false && settings?.[key] !== 'false';

/**
 * Seconds until the next quarter hour starts (the current price changes),
 * within the core bounds.
 * @param {Date} at
 */
function ttlSeconds(at) {
  const toNext = Math.ceil((QUARTER_MS - (at.getTime() % QUARTER_MS)) / 1000);
  return Math.min(3600, Math.max(10, toNext + 5));
}

/**
 * @param {object} options
 * @param {ReturnType<ReturnType<import('./market.js').createMarket>['snapshot']>} options.snapshot
 * @param {string} options.language the user's language, sent by the core
 * @param {Record<string, unknown>} [options.settings] the widget's settings
 */
export function buildPricesContent({ snapshot, language, settings = {} }) {
  const t = (text) => pick(text, language);
  const showTomorrow = isOn(settings, 'show_tomorrow');
  const showWind = isOn(settings, 'show_wind');
  const { current, todaySlots, todaySummary, wind } = snapshot;
  const tomorrowSlots = showTomorrow ? snapshot.tomorrowSlots : [];
  const tomorrowSummary = showTomorrow ? snapshot.tomorrowSummary : null;

  if (todaySlots.length === 0 && tomorrowSlots.length === 0) {
    return {
      ttl_seconds: 300,
      components: [{ type: 'text', variant: 'body', text: t(TEXT.noPrices) }],
    };
  }

  const components = [{ type: 'text', variant: 'caption', text: t(TEXT.caption) }];

  if (current) {
    components.push({
      type: 'value',
      label: t(TEXT.now),
      value: round3(current.price),
      unit: '€/kWh',
      icon: 'zap',
    });
  }
  if (todaySummary) {
    components.push({
      type: 'value',
      label: t(TEXT.average),
      value: round3(todaySummary.average),
      unit: '€/kWh',
      icon: 'activity',
    });
  }
  if (showWind && wind !== null) {
    components.push({
      type: 'value',
      label: t(TEXT.wind),
      value: Math.round(wind),
      unit: '%',
      icon: 'wind',
    });
  }

  const points = (slots) =>
    slots.map((slot) => ({ t: slot.start.toISOString(), v: round3(slot.price) }));
  const series = [];
  if (todaySlots.length > 0) {
    series.push({ name: t(TEXT.today), points: points(todaySlots) });
  }
  if (tomorrowSlots.length > 0) {
    series.push({ name: t(TEXT.tomorrow), points: points(tomorrowSlots) });
  }
  const annotations = [];
  for (const summary of [todaySummary, tomorrowSummary]) {
    if (summary) {
      annotations.push(
        {
          t: summary.min.start.toISOString(),
          value: round3(summary.min.price),
          label: `${t(TEXT.min)} ${marketTime(summary.min.start)}`,
          color: WIDGET_COLORS.SUCCESS,
        },
        {
          t: summary.max.start.toISOString(),
          value: round3(summary.max.price),
          label: `${t(TEXT.max)} ${marketTime(summary.max.start)}`,
          color: WIDGET_COLORS.DANGER,
        },
      );
    }
  }
  components.push({
    type: 'chart',
    chart_type: WIDGET_CHART_TYPES.STEPLINE,
    unit: '€/kWh',
    series,
    annotations,
    now_marker: true,
  });

  const items = [];
  const cheapest = (summary) =>
    `${marketTime(summary.min.start)} · ${formatPrice(summary.min.price, language)} €/kWh`;
  if (todaySummary) {
    items.push({
      label: t(TEXT.cheapestToday),
      value: cheapest(todaySummary),
      icon: 'trending-down',
      color: WIDGET_COLORS.SUCCESS,
    });
  }
  if (tomorrowSummary) {
    items.push(
      {
        label: t(TEXT.cheapestTomorrow),
        value: cheapest(tomorrowSummary),
        icon: 'trending-down',
        color: WIDGET_COLORS.SUCCESS,
      },
      {
        label: t(TEXT.tomorrowAverage),
        value: `${formatPrice(tomorrowSummary.average, language)} €/kWh`,
        icon: 'activity',
        color: WIDGET_COLORS.INFO,
      },
    );
  } else if (showTomorrow) {
    items.push({
      label: t(TEXT.tomorrow),
      value: t(TEXT.notPublished),
      icon: 'clock',
      color: WIDGET_COLORS.NEUTRAL,
    });
  }
  if (showWind && wind !== null) {
    const surplus = wind >= WIND_SURPLUS_PERCENT;
    items.push({
      label: t(TEXT.wind),
      value: t(surplus ? TEXT.windSurplus : TEXT.windNormal),
      icon: 'wind',
      color: surplus ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL,
    });
  }
  components.push({ type: 'status', items });

  return { ttl_seconds: ttlSeconds(snapshot.at), components };
}
