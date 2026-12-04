// -----------------------------------------------------------------------------
// The dashboard widget: valid for the core, within its budget, localized, and
// its two settings hide what they say.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { buildPricesContent, WIDGET } from '../src/widget.js';
import { createWorld } from './helpers/world.js';

const texts = (content) => content.components.filter((c) => c.type === 'text');

test('the widget content is valid and within the core budget', async () => {
  const { gladys } = await createWorld();
  for (const language of ['en', 'fr', 'de', 'es']) {
    const ack = await gladys.fake.widgetGet(WIDGET.PRICES, { language, settings: {} });
    assert.equal(ack.success, true);
    const { content } = ack.data;
    const report = validateWidgetContent(content);
    assert.deepEqual(report.errors ?? [], [], language);
    assert.deepEqual(report.warnings ?? [], [], language);
    assert.ok(content.components.length <= 8);
    assert.ok(texts(content).length <= 2);
    const chart = content.components.find((c) => c.type === 'chart');
    assert.deepEqual(
      chart.series.map((s) => s.points.length),
      [96, 96],
    );
    assert.ok(content.ttl_seconds >= 10 && content.ttl_seconds <= 3600);
  }
});

test('the settings hide tomorrow and the wind', async () => {
  const world = await createWorld();
  const snapshot = world.app.market.snapshot();
  const full = buildPricesContent({ snapshot, language: 'en', settings: {} });
  const bare = buildPricesContent({
    snapshot,
    language: 'en',
    settings: { show_tomorrow: false, show_wind: false },
  });
  const chart = (content) => content.components.find((c) => c.type === 'chart');
  assert.equal(chart(full).series.length, 2);
  assert.equal(chart(bare).series.length, 1);
  const all = (content) => JSON.stringify(content);
  assert.match(all(full), /Wind/);
  assert.doesNotMatch(all(bare), /Wind|Tomorrow/);
});

test('before any price, the widget says so', () => {
  const content = buildPricesContent({
    snapshot: {
      at: new Date(),
      current: null,
      todaySlots: [],
      todaySummary: null,
      tomorrowSlots: [],
      tomorrowSummary: null,
      wind: null,
    },
    language: 'de',
  });
  assert.match(content.components[0].text, /Noch kein Preis/);
});
