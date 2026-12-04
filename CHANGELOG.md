# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-04

### Added

- The Green Planet Energy device (Ökostrom flex, Germany): price of the current
  quarter hour, today's average, lowest and highest price and cheapest time,
  tomorrow's figures once published, and the wind signal of Green Planet
  Energy's wind farms with a wind surplus sensor.
- The "Electricity prices" dashboard widget: the price curve of today and
  tomorrow, the current price, the cheapest times and the wind, with settings to
  hide tomorrow and the wind.
- Scene triggers "Cheapest time of the day begins" (15 minutes to 8 hours) and
  "Price goes below a threshold" (once per crossing).
- An energy contract template "Green Planet Energy Ökostrom flex" and its
  quarter-hour price calendar: Gladys prices your meter's consumption with the
  real price of each quarter hour.
- A "Refresh the prices now" action.
- Documentation in English, French, German and Spanish.

[Unreleased]: https://github.com/guim31/gladys-green-planet-energy/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-green-planet-energy/releases/tag/v1.0.0
