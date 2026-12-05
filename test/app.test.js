// The whole integration against the fake Gladys of the SDK, a made-up REST
// machine and fake sockets (test/helpers/machine.js): discovery, devices,
// states, a full shot, the triggers, the commands and the brewing switch,
// the widgets and their buttons, a lost machine.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';

import { createApp, LOST_GRACE_MS, IDLE_PUBLISH_MS } from '../src/app.js';
import { createMeticulousApi } from '../src/meticulous-api.js';
import { ADDRESS, PROFILES, fakeMachine, fakeLive, frame, shotEntry } from './helpers/machine.js';

const T0 = Date.parse('2026-12-05T07:00:00Z');
const EXT = 'ext:test-integration:machine:0042';
const MDNS = [
  {
    name: 'meticulous0042._meticulous._tcp.local',
    host: 'meticulous0042.local',
    addresses: ['fe80::1', ADDRESS.host],
    port: 80,
    txt: ['server_name=meticulous0042', `ips=${ADDRESS.host}`],
  },
];

async function start({
  config = { language: 'en' },
  fetch = fakeMachine(),
  scan = MDNS,
  statePath = null,
  created = true,
  connect = true,
} = {}) {
  const clock = { now: T0 };
  const live = fakeLive();
  const gladys = createFakeGladys({ config: { ...config }, scanResults: { mdns: scan } });
  const app = createApp(gladys, {
    api: createMeticulousApi({ fetch }),
    live,
    now: () => clock.now,
    sleep: async (ms) => {
      clock.now += ms;
    },
    statePath,
    tickMs: 0,
    timezone: 'Europe/Paris',
  });
  await gladys.connect();
  await app.idle();
  if (created) {
    for (const device of gladys.fake.discoveredDevices) await gladys.fake.deviceCreated(device);
  }
  const socket = () => live.sockets.at(-1);
  const emit = async (event, payload) => {
    socket().emit(event, payload);
    await app.idle();
  };
  if (connect && live.sockets.length > 0) await emit('connect');
  const advance = async (ms) => {
    clock.now += ms;
    await app.tick();
    await app.idle();
  };
  const state = (key) => gladys.fake.lastState(`${EXT}:${key}`);
  const events = (key) => gladys.fake.sceneEvents.filter((e) => e.key === key).map((e) => e.data);
  return { gladys, app, fetch, live, clock, emit, advance, state, events, socket };
}

test('discovery by mDNS through Gladys, then GET /machine: one device keyed by the serial', async () => {
  const { gladys, live } = await start({ created: false, connect: false });
  assert.deepEqual(
    gladys.fake.scans.map((scan) => scan.type),
    ['mdns'],
  );
  const [device] = gladys.fake.discoveredDevices;
  assert.equal(device.external_id, EXT);
  assert.equal(device.name, 'Kitchen');
  assert.equal(device.should_poll, false);
  assert.deepEqual(
    device.params.map((p) => [p.name, p.value]),
    [
      ['METICULOUS_HOST', ADDRESS.host],
      ['METICULOUS_PORT', '80'],
      ['METICULOUS_SERIAL', '0042'],
    ],
  );
  // The IPv4 address of the mDNS answer, port 80.
  assert.deepEqual(
    live.sockets.map((s) => s.address),
    [ADDRESS],
  );
});

test('a typed address works without discovery; an unknown host is left out', async () => {
  const fetch = fakeMachine();
  const { gladys } = await start({
    config: { language: 'en', discovery: false, machines: `${ADDRESS.host}, 10.0.0.9` },
    fetch,
    created: false,
    connect: false,
  });
  assert.equal(gladys.fake.scans.length, 0);
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((d) => d.external_id),
    [EXT],
  );
  assert.ok(fetch.calls.includes('10.0.0.9/api/v1/machine'));
});

test('on connect: profiles, last shot and statistics read, every state published', async () => {
  const { state, app } = await start();
  const model = app.model(EXT);
  assert.deepEqual(
    model.profiles.map((p) => p.name),
    ['Italian', 'Slow-Mo Blossom'],
  );
  assert.equal(state('total_shots'), 128);
  assert.equal(state('last_shot_weight'), 36.2);
  assert.equal(state('last_shot_duration'), 28);
  // No status frame yet: the machine is "Offline" until the firmware speaks.
  assert.equal(state('status'), 'Offline');
});

test('the status frames: state text at once, numbers throttled at rest', async () => {
  const { gladys, emit, state, advance } = await start();
  await emit('status', frame());
  assert.equal(state('status'), 'Idle');
  assert.equal(state('profile'), 'Italian');
  assert.equal(state('temperature'), 89.6);
  const before = gladys.fake.states.length;
  await emit('status', frame({ t: 90.1 }));
  assert.equal(gladys.fake.states.length, before, 'nothing new within the idle gap');
  // The clock publishes what waited, once the idle gap is over.
  await advance(IDLE_PUBLISH_MS);
  assert.equal(state('temperature'), 90.1);
});

test('a full shot: ready, started, finished with the saved shot; states and triggers', async () => {
  const fetch = fakeMachine();
  const { emit, events, state } = await start({ fetch });
  await emit('status', frame());
  await emit('status', frame({ state: 'brewing', name: 'heating' }));
  assert.equal(state('status'), 'Heating');
  await emit('status', frame({ state: 'brewing', name: 'click to start' }));
  assert.equal(state('status'), 'Ready to brew');
  assert.deepEqual(events('ready_to_brew'), [
    { device: EXT, machine: 'Kitchen', profile: 'Italian' },
  ]);
  // The saved shot appears in the history at the end.
  fetch.machine.lastShot = shotEntry({
    id: 'shot-2',
    time: T0 / 1000,
    weight: 38.4,
    seconds: 31.2,
    peak: 9.4,
  });
  fetch.machine.total = 129;
  await emit('status', frame({ state: 'brewing', name: 'Infusion', extracting: true, p: 3, w: 1 }));
  await emit(
    'status',
    frame({ state: 'brewing', name: 'Infusion', extracting: true, p: 9.4, w: 20 }),
  );
  assert.equal(events('shot_started').length, 1);
  assert.equal(state('status'), 'Extracting');
  await emit('status', frame({ state: 'brewing', name: 'retracting', p: 0, w: 38 }));
  await emit('status', frame({ state: 'idle', name: 'idle', w: 38 }));
  const [finished] = events('shot_finished');
  assert.deepEqual(
    { ...finished, summary: undefined },
    {
      device: EXT,
      machine: 'Kitchen',
      profile: 'Italian',
      weight_g: 38.4,
      duration_s: 31.2,
      max_pressure_bar: 9.4,
      summary: undefined,
    },
  );
  assert.equal(finished.summary, 'Italian: 38.4 g in 31.2 s, up to 9.4 bar.');
  assert.equal(state('last_shot_weight'), 38.4);
  assert.equal(state('total_shots'), 129);
  assert.equal(events('shot_started').length, 1, 'once per shot');
});

test('a session stopped while heating is not a shot', async () => {
  const { emit, events } = await start();
  await emit('status', frame());
  await emit('status', frame({ state: 'brewing', name: 'heating' }));
  await emit('status', frame());
  assert.deepEqual(events('shot_finished'), []);
  assert.deepEqual(events('shot_started'), []);
});

test('the saved shot never shows: the live values are used', async () => {
  const { emit, events } = await start();
  await emit('status', frame());
  await emit(
    'status',
    frame({ state: 'brewing', name: 'x', extracting: true, p: 8.8, w: 30, profileTime: 25000 }),
  );
  await emit('status', frame());
  const [finished] = events('shot_finished');
  assert.deepEqual(
    [finished.weight_g, finished.duration_s, finished.max_pressure_bar],
    [30, 25, 8.8],
  );
});

test('messages of the machine and the heater countdown', async () => {
  const { emit, events, state } = await start();
  await emit('status', frame());
  await emit('heater_status', 540);
  assert.equal(state('preheat_remaining'), 540);
  assert.equal(state('status'), 'Preheating');
  await emit('notification', { id: 'n1', message: 'Water tank empty' });
  assert.deepEqual(events('machine_message'), [
    { device: EXT, machine: 'Kitchen', message: 'Water tank empty' },
  ]);
});

test('a machine silent for the grace delay is lost, then back', async () => {
  const { emit, events, advance, state } = await start();
  await emit('status', frame());
  await emit('disconnect', 'transport close');
  await advance(LOST_GRACE_MS - 1000);
  assert.deepEqual(events('connection_changed'), []);
  await advance(2000);
  assert.deepEqual(events('connection_changed'), [
    { device: EXT, machine: 'Kitchen', state: 'lost', error: 'transport close' },
  ]);
  assert.equal(state('status'), 'Offline');
  await emit('connect');
  assert.equal(events('connection_changed').at(-1).state, 'back');
});

test('scene actions: preheat, tare, stop, load a profile by name, last shot', async () => {
  const fetch = fakeMachine();
  const { gladys, emit } = await start({ fetch });
  await emit('status', frame());
  for (const key of ['preheat', 'tare', 'stop']) {
    assert.equal((await gladys.fake.sceneAction(key, {})).success, true, key);
  }
  assert.deepEqual(fetch.machine.actions, ['preheat', 'tare', 'stop']);
  const loaded = await gladys.fake.sceneAction('load_profile', { device: EXT, profile: 'slow-mo' });
  assert.deepEqual(loaded.data.outputs, { profile_name: 'Slow-Mo Blossom' });
  assert.deepEqual(fetch.machine.loads, [PROFILES[1].id]);
  const unknown = await gladys.fake.sceneAction('load_profile', { profile: 'Lungo' });
  assert.equal(unknown.success, false);
  const last = await gladys.fake.sceneAction('last_shot', {});
  assert.equal(last.data.outputs.found, true);
  assert.equal(last.data.outputs.weight_g, 36.2);
});

test('starting a shot or a purge needs "Allow starting a shot"; ready means continue', async () => {
  const fetch = fakeMachine();
  const { gladys, emit } = await start({ fetch });
  await emit('status', frame());
  const refused = await gladys.fake.sceneAction('start_shot', {});
  assert.equal(refused.success, false);
  assert.equal((await gladys.fake.sceneAction('purge', {})).success, false);
  assert.deepEqual(fetch.machine.actions, []);
  await gladys.fake.configUpdated({ language: 'en', allow_brewing: true });
  await gladys.fake.sceneAction('start_shot', {});
  await emit('status', frame({ state: 'brewing', name: 'click to start' }));
  await gladys.fake.sceneAction('start_shot', {});
  assert.deepEqual(fetch.machine.actions, ['start', 'continue']);
});

test('a refusal of the machine fails the action with its reason', async () => {
  const fetch = fakeMachine();
  fetch.machine.refuse = 'load';
  const { gladys } = await start({ fetch });
  const answer = await gladys.fake.sceneAction('load_profile', { profile: 'Italian' });
  assert.equal(answer.success, false);
  assert.match(answer.error, /busy/);
});

test('widgets: valid contents in every language, buttons by status', async () => {
  const { gladys, emit } = await start({ config: { language: 'en', allow_brewing: true } });
  await emit('status', frame());
  for (const language of ['en', 'fr', 'de', 'es']) {
    for (const key of ['machine', 'last_shot', 'profiles']) {
      const content = (await gladys.fake.widgetGet(key, { language })).data.content;
      assert.deepEqual(validateWidgetContent(content), [], `${key} ${language}`);
    }
  }
  const idle = (await gladys.fake.widgetGet('machine', { language: 'en' })).data.content;
  assert.deepEqual(
    idle.components.filter((c) => c.type === 'button').map((c) => c.action.key),
    ['preheat', 'tare', 'load_profile', 'start'],
  );
  await emit('status', frame({ state: 'brewing', name: 'Infusion', extracting: true, p: 9 }));
  const brewing = (await gladys.fake.widgetGet('machine', { language: 'en' })).data.content;
  assert.deepEqual(
    brewing.components.filter((c) => c.type === 'button').map((c) => c.action.key),
    ['tare', 'stop'],
  );
  const shot = (await gladys.fake.widgetGet('last_shot', { language: 'fr' })).data.content;
  const chart = shot.components.find((c) => c.type === 'chart');
  assert.equal(chart.series.length, 3);
  assert.ok(chart.series.every((s) => s.points.length <= 300));
});

test('widget buttons: toasts, the profile chosen in the form, the brewing switch', async () => {
  const fetch = fakeMachine();
  const { gladys, emit } = await start({ fetch });
  await emit('status', frame());
  const preheat = await gladys.fake.widgetAction('machine', 'preheat', { machine: EXT });
  assert.equal(preheat.data.message.en, 'Preheating Kitchen.');
  const load = await gladys.fake.widgetAction(
    'profiles',
    'load_profile',
    { machine: EXT },
    { values: { profile: PROFILES[1].id } },
  );
  assert.equal(load.data.message.fr, '« Slow-Mo Blossom » chargé sur Kitchen.');
  const start2 = await gladys.fake.widgetAction('machine', 'start', { machine: EXT });
  assert.match(start2.data.message.en, /Allow starting a shot/);
  assert.deepEqual(fetch.machine.actions, ['preheat']);
});

test('the machines found are kept in /data (0600) and reached at the next start', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'meticulous-'));
  const statePath = join(dir, 'state.json');
  const first = await start({ statePath });
  first.app.stop();
  assert.equal(statSync(statePath).mode & 0o777, 0o600);
  const second = await start({ statePath, scan: [] });
  assert.deepEqual(
    second.gladys.fake.discoveredDevices.map((d) => d.external_id),
    [EXT],
  );
});

test('a machine switched off at start-up is kept from /data and waits for its socket', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'meticulous-'));
  const statePath = join(dir, 'state.json');
  (await start({ statePath })).app.stop();
  const fetch = fakeMachine();
  fetch.machine.up = false;
  const { live, gladys } = await start({ statePath, fetch, scan: [], connect: false });
  assert.equal(live.sockets.length, 1);
  assert.equal(gladys.fake.connectionStatus.connected, false);
});

test('every feature is read-only', async () => {
  const { gladys } = await start();
  const device = gladys.fake.discoveredDevices[0];
  const answer = await gladys.fake.setValue(device, device.features[0], 1);
  assert.equal(answer.success, false);
});
