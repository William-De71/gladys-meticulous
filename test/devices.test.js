// The device Gladys receives: the rules of the core the fake Gladys does not
// check (min / max / read_only / has_feedback everywhere, known category /
// type / unit, poll), and its states.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { buildDevice, buildStates, FEATURE_KEYS } from '../src/device.js';
import { createModel, applyStatus, parseShot } from '../src/machine.js';
import { frame, shotEntry } from './helpers/machine.js';

const gladys = {
  externalIds: (type, id) => ({
    device: `ext:t:${type}:${id}`,
    feature: (key) => `ext:t:${type}:${id}:${key}`,
  }),
};
const model = () => {
  const m = createModel({
    key: 'ext:t:machine:0042',
    id: '0042',
    name: 'Kitchen',
    host: 'h',
    port: 80,
  });
  m.connected = true;
  return m;
};

test('every feature: known category, type and unit, bounds and flags, read-only', () => {
  const device = buildDevice(gladys, model(), 'fr');
  assert.equal(device.should_poll, false);
  assert.equal(device.poll_frequency, undefined);
  const categories = Object.values(DEVICE_FEATURE_CATEGORIES);
  const types = Object.values(DEVICE_FEATURE_TYPES).flatMap((group) => Object.values(group));
  const units = Object.values(DEVICE_FEATURE_UNITS);
  assert.deepEqual(
    device.features.map((f) => f.external_id.split(':').at(-1)),
    FEATURE_KEYS,
  );
  for (const feature of device.features) {
    assert.ok(categories.includes(feature.category), feature.category);
    assert.ok(types.includes(feature.type), feature.type);
    if (feature.unit) assert.ok(units.includes(feature.unit), feature.unit);
    for (const key of ['min', 'max', 'read_only', 'has_feedback'])
      assert.notEqual(feature[key], undefined, `${feature.external_id}.${key}`);
    assert.ok(feature.min <= feature.max, feature.external_id);
    assert.equal(feature.read_only, true);
    assert.ok(feature.name.startsWith('Kitchen – '), feature.name);
    // Gladys accepts no unit on a counter sensor: the name says grams.
    if (feature.category === 'counter-sensor') assert.equal(feature.unit, undefined);
  }
  assert.equal(
    device.features.find((f) => f.external_id.endsWith(':weight')).name,
    'Kitchen – Balance (g)',
  );
});

test('states: texts as text, numbers rounded, nothing for unknown values', () => {
  const m = model();
  assert.deepEqual(
    buildStates(gladys, m, 'en').map((s) => [
      s.device_feature_external_id.split(':').at(-1),
      s.text ?? s.state,
    ]),
    [
      ['status', 'Offline'],
      ['pressure', 0],
      ['preheat_remaining', 0],
    ],
  );
  applyStatus(m, frame({ p: 9.04, w: 36.46, t: 92.36 }), 0);
  m.lastShot = parseShot(shotEntry({ weight: 36.24, seconds: 27.36 }));
  m.totalShots = 12;
  const states = Object.fromEntries(
    buildStates(gladys, m, 'de').map((s) => [
      s.device_feature_external_id.split(':').at(-1),
      s.text ?? s.state,
    ]),
  );
  assert.deepEqual(states, {
    status: 'Bereit',
    profile: 'Italian',
    temperature: 92.4,
    pressure: 9,
    weight: 36,
    preheat_remaining: 0,
    last_shot_weight: 36.2,
    last_shot_duration: 27.4,
    total_shots: 12,
  });
});
