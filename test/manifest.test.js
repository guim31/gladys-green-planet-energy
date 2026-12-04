// -----------------------------------------------------------------------------
// Consistency checks between `gladys-assistant-integration.json` and the code.
// The manifest is validated by the store indexer, but nothing there can know
// which handlers the code actually registers — these tests keep both in sync.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DEFAULT_CONFIG, LANGUAGES } from '../src/config.js';
import { CALENDAR_KEY, TEMPLATE_KEY } from '../src/calendar.js';
import { THRESHOLDS, TRIGGER, WINDOW_MINUTES } from '../src/triggers.js';
import { WIDGET, WIDGET_SETTINGS } from '../src/widget.js';
import { createWorld } from './helpers/world.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const manifest = JSON.parse(await read('../gladys-assistant-integration.json'));
const pkg = JSON.parse(await read('../package.json'));

const keysOf = (list) => (list ?? []).map((entry) => entry.key);

// Minimum version of the manifest `gladys_version` range, e.g. [5, 1, 0].
function minGladysVersion() {
  const match = manifest.gladys_version.match(/>=\s*(\d+)\.(\d+)\.(\d+)/);
  assert.ok(match, 'gladys_version must declare a minimum version');
  return match.slice(1).map(Number);
}

function isAtLeast(version, required) {
  for (let i = 0; i < required.length; i += 1) {
    if (version[i] !== required[i]) {
      return version[i] > required[i];
    }
  }
  return true;
}

test('the identity of the integration', () => {
  assert.equal(manifest.type, 'device');
  assert.equal(manifest.name, 'Green Planet Energy');
  assert.deepEqual(manifest.categories, ['energy']);
  // A public cloud API, nothing on the LAN.
  assert.deepEqual(manifest.transports, ['cloud']);
  assert.equal(
    manifest.docker_image,
    `ghcr.io/guim31/gladys-green-planet-energy:${manifest.version}`,
  );
  assert.equal(
    manifest.cover_image,
    'https://raw.githubusercontent.com/guim31/gladys-green-planet-energy/main/cover.png',
  );
});

test('categories and capability fields require the right Gladys', () => {
  // Older cores reject any unknown manifest field: categories need 4.86,
  // widgets and scene triggers 5.1, energy_contracts 5.2, countries 5.3.
  assert.ok(isAtLeast(minGladysVersion(), [5, 3, 0]), manifest.gladys_version);
  assert.match(pkg.dependencies['@gladysassistant/integration-sdk'], /^\^0\.16\./);
});

test('the manifest version is the package version, and the image is tagged with it', () => {
  assert.equal(manifest.version, pkg.version, 'manifest version must match package.json');
  assert.ok(manifest.docker_image.endsWith(`:${manifest.version}`));
});

test('config_schema defaults are DEFAULT_CONFIG, and every config key is declared', () => {
  const fields = manifest.config_schema.filter((f) => f.type !== 'section');
  assert.deepEqual(keysOf(fields).sort(), Object.keys(DEFAULT_CONFIG).sort());
  for (const field of fields) {
    assert.equal(field.default, DEFAULT_CONFIG[field.key], `default of ${field.key}`);
    // A public API: nothing to keep secret.
    assert.notEqual(field.type, 'secret');
  }
  const language = fields.find((f) => f.key === 'language');
  assert.deepEqual(
    language.options.map((o) => o.value),
    LANGUAGES,
  );
  assert.equal(language.default, 'fr');
});

test('section fields are purely presentational', () => {
  const sections = manifest.config_schema.filter((f) => f.type === 'section');
  assert.ok(sections.length > 0);
  for (const section of sections) {
    assert.equal(section.required, undefined);
    assert.equal(section.default, undefined);
    assert.equal(section.placeholder, undefined);
    for (const link of section.links ?? []) {
      assert.match(link.url, /^https:\/\//);
    }
  }
  // The brand notice the store asks for.
  assert.match(sections[0].description.en, /Not affiliated with Green Planet Energy/);
});

test('the catalog description holds 10 to 100 characters per language', () => {
  for (const [lang, text] of Object.entries(manifest.description)) {
    assert.ok(text.length >= 10 && text.length <= 100, `description.${lang}: ${text.length}`);
  }
});

test('every manifest action has a handler that answers', async () => {
  const { gladys } = await createWorld();
  assert.deepEqual(keysOf(manifest.actions), ['refresh']);
  for (const key of keysOf(manifest.actions)) {
    const ack = await gladys.fake.action(key);
    assert.equal(ack.success, true, `action ${key}: ${ack.error}`);
  }
});

test('the declared widget is the one the code serves, with its settings', async () => {
  assert.deepEqual(keysOf(manifest.widgets), Object.values(WIDGET));
  const [widget] = manifest.widgets;
  assert.deepEqual(keysOf(widget.settings), WIDGET_SETTINGS);
  for (const setting of widget.settings) {
    assert.equal(setting.type, 'boolean');
    assert.equal(setting.default, true);
  }
  const { gladys } = await createWorld();
  const ack = await gladys.fake.widgetGet(WIDGET.PRICES);
  assert.equal(ack.success, true);
});

test('the scene triggers are the ones the code fires, with the same choices', () => {
  assert.deepEqual(keysOf(manifest.scene_triggers).sort(), Object.values(TRIGGER).sort());
  const field = (key) => manifest.scene_triggers.find((t) => t.key === key).fields[0];
  assert.equal(field(TRIGGER.CHEAPEST_WINDOW).key, 'duration');
  assert.deepEqual(
    field(TRIGGER.CHEAPEST_WINDOW).options.map((o) => o.value),
    WINDOW_MINUTES.map(String),
  );
  assert.equal(field(TRIGGER.PRICE_BELOW).key, 'threshold');
  assert.deepEqual(
    field(TRIGGER.PRICE_BELOW).options.map((o) => o.value),
    THRESHOLDS,
  );
  for (const trigger of manifest.scene_triggers) {
    // One event goes out per matching value: a wildcard would run a scene
    // several times a quarter hour.
    assert.equal(trigger.fields.length, 1);
    assert.equal(trigger.fields[0].required, true, `${trigger.key}: the field must be required`);
    assert.equal(trigger.fields[0].type, 'select');
  }
});

test('the event data carries exactly the declared variables and filters', async () => {
  // 03:00 in Berlin on 3 December: the cheapest quarter hour of the day
  // begins; 10:00: the price goes below 1.00 €/kWh.
  const world = await createWorld({ at: '2026-12-03T02:00:30Z' });
  world.clock.set('2026-12-03T09:00:30Z');
  await world.app.cycle();
  const events = world.gladys.fake.sceneEvents;
  assert.deepEqual([...new Set(events.map((e) => e.key))].sort(), Object.values(TRIGGER).sort());
  for (const event of events) {
    const trigger = manifest.scene_triggers.find((t) => t.key === event.key);
    assert.ok(trigger, `undeclared trigger ${event.key}`);
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    assert.deepEqual(Object.keys(event.data).sort(), [...new Set(declared)].sort());
    for (const variable of trigger.variables) {
      assert.equal(typeof event.data[variable.key], variable.type, variable.key);
    }
  }
});

test('the energy calendar the code feeds is the one the template reads', async () => {
  const { calendars, templates } = manifest.energy_contracts;
  assert.deepEqual(calendars, [
    {
      key: CALENDAR_KEY,
      granularity: 'fifteen_minutes',
      currency: 'EUR',
      timezone: 'Europe/Berlin',
    },
  ]);
  assert.deepEqual(keysOf(templates), [TEMPLATE_KEY]);
  const [template] = templates;
  assert.equal(template.pricing_mode, 'rules');
  assert.deepEqual(template.calendars, [CALENDAR_KEY]);
  assert.deepEqual(template.tariff.calendars, [CALENDAR_KEY]);
  const energy = template.tariff.components.find((c) => c.kind === 'consumption');
  assert.equal(energy.rules[0].price_from_calendar, CALENDAR_KEY);
  // Every placeholder names a declared input.
  const inputs = new Set(keysOf(template.inputs));
  for (const [, key] of JSON.stringify(template.tariff).matchAll(/\{\{input:([a-z_]+)\}\}/g)) {
    assert.ok(inputs.has(key), key);
  }
  const { gladys } = await createWorld();
  assert.equal(gladys.fake.energyCalendars[CALENDAR_KEY].length, 288);
});

test('the documentation exists in the four languages', async () => {
  for (const lang of ['en', 'fr', 'de', 'es']) {
    const doc = await read(`../docs/${lang}.md`);
    assert.ok(doc.length >= 300, `docs/${lang}.md`);
    assert.match(doc, /Green Planet Energy/);
  }
});

test('the catalog countries: Germany, which needs Gladys >= 5.3.0', () => {
  assert.deepEqual(manifest.countries, ['DE']);
  assert.ok(isAtLeast(minGladysVersion(), [5, 3, 0]), 'countries needs Gladys 5.3.0');
});
