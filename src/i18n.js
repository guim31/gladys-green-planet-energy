// -----------------------------------------------------------------------------
// Every text the integration shows to the user, in the four languages of the
// Gladys interface (en, fr, de, es). German says "du", Spanish says "usted",
// like the rest of guim31's integrations. The vocabulary follows the Gladys
// interface (Strompreis, Precio de la electricidad...).
//
//   - NAMES    : the feature names, frozen when the user adds the device, in
//                the language of the configuration;
//   - TEXT     : the fixed texts (widget, connection status, device);
//   - MESSAGES : the texts built from a value.
//
// test/i18n.test.js checks that every entry carries exactly the four
// languages.
// -----------------------------------------------------------------------------

/** Feature names, by language then feature key (≤ 40 characters). */
export const NAMES = {
  en: {
    price_now: 'Current price (€/kWh)',
    price_avg_today: 'Average price today (€/kWh)',
    price_min_today: 'Lowest price today (€/kWh)',
    price_max_today: 'Highest price today (€/kWh)',
    cheapest_time_today: 'Cheapest time today',
    price_avg_tomorrow: 'Average price tomorrow (€/kWh)',
    price_min_tomorrow: 'Lowest price tomorrow (€/kWh)',
    price_max_tomorrow: 'Highest price tomorrow (€/kWh)',
    cheapest_time_tomorrow: 'Cheapest time tomorrow',
    wind_signal: 'Wind signal (% vs daily average)',
    wind_surplus: 'Wind surplus',
  },
  fr: {
    price_now: 'Prix actuel (€/kWh)',
    price_avg_today: 'Prix moyen du jour (€/kWh)',
    price_min_today: 'Prix min du jour (€/kWh)',
    price_max_today: 'Prix max du jour (€/kWh)',
    cheapest_time_today: 'Heure la moins chère du jour',
    price_avg_tomorrow: 'Prix moyen de demain (€/kWh)',
    price_min_tomorrow: 'Prix min de demain (€/kWh)',
    price_max_tomorrow: 'Prix max de demain (€/kWh)',
    cheapest_time_tomorrow: 'Heure la moins chère demain',
    wind_signal: 'Signal vent (% / moyenne du jour)',
    wind_surplus: 'Surplus éolien',
  },
  de: {
    price_now: 'Aktueller Strompreis (€/kWh)',
    price_avg_today: 'Durchschnittspreis heute (€/kWh)',
    price_min_today: 'Tiefstpreis heute (€/kWh)',
    price_max_today: 'Höchstpreis heute (€/kWh)',
    cheapest_time_today: 'Günstigste Zeit heute',
    price_avg_tomorrow: 'Durchschnittspreis morgen (€/kWh)',
    price_min_tomorrow: 'Tiefstpreis morgen (€/kWh)',
    price_max_tomorrow: 'Höchstpreis morgen (€/kWh)',
    cheapest_time_tomorrow: 'Günstigste Zeit morgen',
    wind_signal: 'Windsignal (% zum Tagesmittel)',
    wind_surplus: 'Windüberschuss',
  },
  es: {
    price_now: 'Precio actual (€/kWh)',
    price_avg_today: 'Precio medio de hoy (€/kWh)',
    price_min_today: 'Precio mínimo de hoy (€/kWh)',
    price_max_today: 'Precio máximo de hoy (€/kWh)',
    cheapest_time_today: 'Hora más barata de hoy',
    price_avg_tomorrow: 'Precio medio de mañana (€/kWh)',
    price_min_tomorrow: 'Precio mínimo de mañana (€/kWh)',
    price_max_tomorrow: 'Precio máximo de mañana (€/kWh)',
    cheapest_time_tomorrow: 'Hora más barata de mañana',
    wind_signal: 'Señal eólica (% / media del día)',
    wind_surplus: 'Excedente eólico',
  },
};

/** Fixed texts. */
export const TEXT = {
  // Widget (labels ≤ 24, captions ≤ 80)
  now: { en: 'Now', fr: 'Maintenant', de: 'Jetzt', es: 'Ahora' },
  average: {
    en: 'Today average',
    fr: 'Moyenne du jour',
    de: 'Schnitt heute',
    es: 'Media de hoy',
  },
  wind: { en: 'Wind', fr: 'Vent', de: 'Wind', es: 'Viento' },
  today: { en: 'Today', fr: "Aujourd'hui", de: 'Heute', es: 'Hoy' },
  tomorrow: { en: 'Tomorrow', fr: 'Demain', de: 'Morgen', es: 'Mañana' },
  min: { en: 'Min', fr: 'Min', de: 'Min', es: 'Mín' },
  max: { en: 'Max', fr: 'Max', de: 'Max', es: 'Máx' },
  cheapestToday: {
    en: 'Cheapest today',
    fr: "Moins cher aujourd'hui",
    de: 'Am günstigsten heute',
    es: 'Más barato hoy',
  },
  cheapestTomorrow: {
    en: 'Cheapest tomorrow',
    fr: 'Moins cher demain',
    de: 'Am günstigsten morgen',
    es: 'Más barato mañana',
  },
  tomorrowAverage: {
    en: 'Tomorrow average',
    fr: 'Moyenne de demain',
    de: 'Schnitt morgen',
    es: 'Media de mañana',
  },
  notPublished: {
    en: 'Not published yet',
    fr: 'Pas encore publié',
    de: 'Noch nicht veröffentlicht',
    es: 'Aún no publicado',
  },
  windSurplus: {
    en: 'Wind surplus',
    fr: 'Surplus éolien',
    de: 'Windüberschuss',
    es: 'Excedente eólico',
  },
  windNormal: {
    en: 'No surplus',
    fr: 'Pas de surplus',
    de: 'Kein Überschuss',
    es: 'Sin excedente',
  },
  caption: {
    en: 'Ökostrom flex: price billed per kWh',
    fr: 'Ökostrom flex : prix facturé par kWh',
    de: 'Ökostrom flex: Abrechnungspreis pro kWh',
    es: 'Ökostrom flex: precio facturado por kWh',
  },
  noPrices: {
    en: 'No price received from Green Planet Energy yet: check the integration logs.',
    fr: "Aucun prix reçu de Green Planet Energy pour l'instant : consultez les logs de l'intégration.",
    de: 'Noch kein Preis von Green Planet Energy erhalten: Sieh dir die Protokolle der Integration an.',
    es: 'Todavía no se ha recibido ningún precio de Green Planet Energy: consulte los registros de la integración.',
  },

  // Configuration screen
  initFailed: {
    en: 'Initialization failed, check the integration logs.',
    fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
    de: 'Initialisierung fehlgeschlagen, sieh dir die Protokolle der Integration an.',
    es: 'La inicialización ha fallado, consulte los registros de la integración.',
  },
  unreachable: {
    en: 'Green Planet Energy cannot be reached: the last known prices stay in use.',
    fr: 'Green Planet Energy est injoignable : les derniers prix connus restent utilisés.',
    de: 'Green Planet Energy ist nicht erreichbar: Die zuletzt bekannten Preise bleiben in Gebrauch.',
    es: 'No se puede acceder a Green Planet Energy: se siguen usando los últimos precios conocidos.',
  },
  noPriceToday: {
    en: 'Green Planet Energy answers, but publishes no price for today.',
    fr: "Green Planet Energy répond, mais ne publie aucun prix pour aujourd'hui.",
    de: 'Green Planet Energy antwortet, veröffentlicht aber keinen Preis für heute.',
    es: 'Green Planet Energy responde, pero no publica ningún precio para hoy.',
  },
};

/** Texts built from a value. */
export const MESSAGES = {
  /**
   * Result of the "Refresh now" action.
   * @param {{ today: number, tomorrow: number, price: string | null }} r
   *   counts of quarter hours, the current price formatted
   */
  refreshed: ({ today, tomorrow, price }) => ({
    en: [
      `Prices received: ${today} quarter hours today, ${tomorrow > 0 ? `${tomorrow} tomorrow` : 'tomorrow not published yet'}.`,
      price ? `Current price: ${price} €/kWh.` : 'No price for the current quarter hour.',
    ].join('\n'),
    fr: [
      `Prix reçus : ${today} quarts d'heure aujourd'hui, ${tomorrow > 0 ? `${tomorrow} demain` : 'demain pas encore publié'}.`,
      price ? `Prix actuel : ${price} €/kWh.` : "Aucun prix pour le quart d'heure en cours.",
    ].join('\n'),
    de: [
      `Preise erhalten: ${today} Viertelstunden heute, ${tomorrow > 0 ? `${tomorrow} morgen` : 'morgen noch nicht veröffentlicht'}.`,
      price ? `Aktueller Preis: ${price} €/kWh.` : 'Kein Preis für die aktuelle Viertelstunde.',
    ].join('\n'),
    es: [
      `Precios recibidos: ${today} cuartos de hora hoy, ${tomorrow > 0 ? `${tomorrow} mañana` : 'mañana todavía no publicado'}.`,
      price ? `Precio actual: ${price} €/kWh.` : 'No hay precio para el cuarto de hora actual.',
    ].join('\n'),
  }),

  /**
   * The refresh action failed.
   * @param {string} reason technical reason (no secret: a public endpoint)
   */
  refreshFailed: (reason) => ({
    en: `Green Planet Energy cannot be reached (${reason}). The last known prices stay in use.`,
    fr: `Green Planet Energy est injoignable (${reason}). Les derniers prix connus restent utilisés.`,
    de: `Green Planet Energy ist nicht erreichbar (${reason}). Die zuletzt bekannten Preise bleiben in Gebrauch.`,
    es: `No se puede acceder a Green Planet Energy (${reason}). Se siguen usando los últimos precios conocidos.`,
  }),

  /** The refresh worked, but no price for today. */
  refreshEmpty: () => TEXT.noPriceToday,
};

/**
 * The text of a multi-language object in `language`, English otherwise.
 * @param {Record<string, string>} text
 * @param {string} language
 */
export function pick(text, language) {
  return text[language] ?? text.en;
}

/**
 * An action failure: Gladys shows the multi-language message in red.
 */
export class ActionFailure extends Error {
  /** @param {Record<string, string>} text */
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}
