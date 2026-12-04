# Green Planet Energy for Gladys Assistant

A [Gladys Assistant](https://gladysassistant.com) integration for the **dynamic
electricity prices of [Green Planet Energy](https://green-planet-energy.de)** (tariff
Ökostrom flex, Germany): the price of the current quarter hour, today's and
tomorrow's figures, the wind signal of Green Planet Energy's own wind farms, a price
chart, scene triggers to run appliances when electricity is cheapest, and an energy
contract that prices your consumption. No account, no API key.

Developed without a Green Planet Energy contract nor a real meter (it is tested on
real answers of the public price endpoint): feedback welcome.

## Features

- **One device, read-only**: current price; today's average, lowest and highest
  price and cheapest time; tomorrow's average, lowest and highest price and cheapest
  time once published; the wind signal (% from the day's average) and a wind surplus
  sensor (+20 % or more). €/kWh.
- **Dashboard widget** "Electricity prices": tiles for now, today's average and the
  wind, a step chart of today and tomorrow with the minimum and maximum marked, the
  cheapest times. Settings hide tomorrow and the wind.
- **Scene triggers**: "Cheapest time of the day begins" (the cheapest run of 15
  minutes to 8 hours — to start a dishwasher once) and "Price goes below a
  threshold" (0.00 to 1.50 €/kWh, once per crossing).
- **Energy contract**: a contract template "Green Planet Energy Ökostrom flex" and
  its quarter-hour price calendar, fed by the integration: Gladys computes the cost
  of your meter's consumption with the real price of each quarter hour.
- Feature names, widget, messages and documentation in English, French, German and
  Spanish.

## Requirements

- Gladys Assistant **5.3.0** or later.
- Internet access from Gladys to `mein.green-planet-energy.de`.

## Installation

In Gladys: **Integrations → Install from GitHub**, enter
`https://github.com/guim31/gladys-green-planet-energy`. Then add the Green Planet
Energy device from the **Discovery** tab, the "Electricity prices" widget on a
dashboard, and, if you want the costs, an "Ökostrom flex" contract on your meter.

The user documentation, in four languages, is in [`docs/`](docs/en.md).

## How it works

The container calls the JSON-RPC endpoint of the customer portal,
`POST https://mein.green-planet-energy.de/p2`: `getVerbrauchspreisUndWindsignal`
for the quarter-hour prices (yesterday to tomorrow, one request an hour at most) and
`getPrognoseWindsignal` for the wind signal of the day (every 3 hours and after
midnight); the last known prices stay in use when a request fails or misses a day. A timer in the container refreshes the states
every minute (the core's `onPoll` is only a fallback, Gladys#3198), publishes only
what changed (plus a 6-hour heartbeat), feeds the energy calendar with new prices
and fires the scene triggers when a quarter hour begins. A day is a day of
Europe/Berlin, whatever the timezone of Gladys; the day the clocks go back (100
quarter hours, wrong labels in the real answer) is read by position.

## Limitations

- Germany only, prices of the Ökostrom flex tariff.
- An endpoint of the customer portal, not a documented API: it may change without
  notice.
- The triggers consider the current day only: a cheapest run never spans midnight.
- Read-only: the integration controls nothing.
- The energy contract costs have not been checked against a real bill.

## Development

Node.js 22+, ESM, no build step. The only runtime dependency is
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js).

```bash
npm install
npm test              # node --test, against the SDK's fake Gladys and a fake endpoint
npm run lint
npm run format:check
npx github:GladysAssistant/integration-store .   # store validator
node scripts/probe.mjs [YYYY-MM-DD]               # the real prices and wind (network)
```

```
index.js              SDK wiring (src/app.js registers the handlers)
src/app.js            refresh cycle, states, calendar, scene events, action, widget
src/gpe.js            client of the price endpoint (JSON-RPC), parsing
src/market.js         known prices and refresh policy
src/prices.js         pure computations (current, summary, cheapest window)
src/device.js         the device and its states
src/triggers.js       scene events of a quarter hour that begins
src/calendar.js       the energy calendar the contract template reads
src/widget.js         the "Electricity prices" widget
src/ledger.js         quarter hours whose scene events are out, kept in /data
src/time.js           the Berlin market clock
src/i18n.js           every user-facing text, four languages
test/fixtures/        real endpoint answers (4 December 2026), Gladys feature table
```

To run it outside Gladys:

```bash
GLADYS_HOST_API_URL="http://localhost:1443" \
GLADYS_INTEGRATION_TOKEN="<token>" \
GLADYS_INTEGRATION_SELECTOR="green-planet-energy" \
GPE_DATA_DIR=./data \
npm start
```

Releases are made by the **Release** workflow (Actions → Release); never edit
the versions by hand. A hand-pushed `vX.Y.Z` tag also builds the image and the
GitHub Release, but then `version` in `package.json` and in the manifest (with
the `docker_image` tag) must be bumped and committed before tagging. See
[`CLAUDE.md`](CLAUDE.md) for the project rules.

## Credits

- [greenplanet-energy-api](https://github.com/petschni/greenplanet-energy-api) by
  petschni (MIT): the endpoint, its method and parameters.
- Home Assistant's
  [`green_planet_energy`](https://github.com/home-assistant/core/tree/dev/homeassistant/components/green_planet_energy)
  integration (Apache-2.0): the set of sensors (current, highest, lowest prices and
  their times) and the cheapest-window service.
- The fixtures in `test/fixtures/green-planet-energy/` are real answers of the
  public endpoint, recorded on 4 December 2026.
- Cover: the Green Planet Energy logo,
  [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Green_Planet_Energy_Logo_seit_2024.svg)
  (public domain, by Green Planet Energy eG).

## Disclaimer

This project is not affiliated with, endorsed or sponsored by Green Planet Energy
eG. "Green Planet Energy" and its logo are trademarks of their owner. The prices are
informational: check your contract.

## License

[Apache-2.0](LICENSE)
