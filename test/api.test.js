// The REST client and the model of a machine, without network.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMeticulousApi, parseAddresses, baseUrl, ERRORS } from '../src/meticulous-api.js';
import { createModel, statusOf, applyStatus, parseShot, identityOf } from '../src/machine.js';
import { ADDRESS, fakeMachine, frame, shotEntry } from './helpers/machine.js';

test('addresses typed: port 80 by default, IPv6 in brackets, junk and duplicates dropped', () => {
  assert.deepEqual(
    parseAddresses(
      'Meticulous.local, http://192.168.1.40:8080/, [fd00::40]:81;fd00::41 192.168.1.40:8080 bad_host:x, a:99999, b@c',
    ),
    [
      { host: 'meticulous.local', port: 80 },
      { host: '192.168.1.40', port: 8080 },
      { host: 'fd00::40', port: 81 },
      { host: 'fd00::41', port: 80 },
    ],
  );
  assert.deepEqual(parseAddresses(undefined), []);
  assert.equal(baseUrl({ host: 'fd00::40', port: 81 }), 'http://[fd00::40]:81');
});

test('the client: machine, profiles, load, actions, last shot, statistics', async () => {
  const fetch = fakeMachine();
  const api = createMeticulousApi({ fetch });
  assert.equal((await api.machine(ADDRESS)).serial, '0042');
  assert.equal((await api.profiles(ADDRESS)).length, 2);
  await api.loadProfile(ADDRESS, '05051ed3-9996-43e8-9da6-963f2b31d481');
  await api.action(ADDRESS, 'preheat');
  assert.deepEqual(fetch.machine.actions, ['preheat']);
  assert.equal((await api.lastShot(ADDRESS)).id, 'shot-1');
  assert.deepEqual((await api.stats(ADDRESS)).total, 128);
  fetch.machine.lastShot = null;
  assert.equal(await api.lastShot(ADDRESS), null);
});

test('errors: unreachable, refused (409), unknown action or id, not a machine, timeout', async () => {
  const fetch = fakeMachine();
  const api = createMeticulousApi({ fetch });
  await assert.rejects(api.machine({ host: '10.0.0.9', port: 80 }), { kind: ERRORS.UNREACHABLE });
  fetch.machine.refuse = 'start';
  await assert.rejects(api.action(ADDRESS, 'start'), { kind: ERRORS.REFUSED });
  await assert.rejects(api.action(ADDRESS, 'reboot'), { kind: ERRORS.INVALID });
  await assert.rejects(api.loadProfile(ADDRESS, '../etc'), { kind: ERRORS.INVALID });
  const html = createMeticulousApi({ fetch: async () => new Response('<html>', { status: 200 }) });
  await assert.rejects(html.machine(ADDRESS), { kind: ERRORS.INVALID });
  const other = createMeticulousApi({ fetch: async () => Response.json({ hello: 1 }) });
  await assert.rejects(other.machine(ADDRESS), { kind: ERRORS.INVALID });
  const slow = createMeticulousApi({
    timeoutMs: 20,
    fetch: (url, { signal }) =>
      new Promise((resolve, reject) => {
        // A real fetch keeps the process alive; the timer of the signal does not.
        const alive = setTimeout(() => {}, 1000);
        signal.addEventListener('abort', () => {
          clearTimeout(alive);
          reject(signal.reason);
        });
      }),
  });
  await assert.rejects(slow.machine(ADDRESS), { kind: ERRORS.TIMEOUT });
});

test('statuses from the frames; a failed sensor ("NaN") is no value', () => {
  const model = createModel({ key: 'k', id: '1', name: 'M', host: 'h', port: 80 });
  assert.equal(statusOf(model), 'offline');
  model.connected = true;
  const cases = [
    [frame(), 'idle'],
    [frame({ state: 'brewing', name: 'heating' }), 'heating'],
    [frame({ state: 'brewing', name: 'Click to start' }), 'ready'],
    [frame({ state: 'brewing', name: 'Pour water and click to continue' }), 'pour_water'],
    [frame({ state: 'brewing', name: 'Bloom', extracting: true }), 'extracting'],
    [frame({ state: 'brewing', name: 'retracting' }), 'finishing'],
    [frame({ state: 'purge', name: 'purge' }), 'purging'],
    [frame({ state: 'home', name: 'home' }), 'homing'],
  ];
  for (const [payload, expected] of cases) {
    applyStatus(model, payload, 0);
    assert.equal(statusOf(model), expected, payload.name);
  }
  applyStatus(model, frame({ p: 'NaN', w: null }), 0);
  assert.deepEqual([model.pressure, model.weight], [null, null]);
  model.preheatRemaining = 10;
  assert.equal(statusOf(model), 'preheating');
  assert.deepEqual(applyStatus(model, null, 0), []);
});

test('the saved shot: yield, time, peak, curve; identity from the serial', () => {
  const shot = parseShot(shotEntry({ seconds: 30, weight: 40, peak: 9 }));
  assert.equal(shot.weight, 40);
  assert.equal(shot.duration, 30);
  assert.ok(shot.maxPressure > 8.9 && shot.maxPressure <= 9);
  assert.equal(shot.at, 1796400000 * 1000);
  assert.equal(shot.curve.length, 301);
  assert.equal(parseShot(null), null);
  assert.deepEqual(identityOf({ serial: 'MET-0042', name: 'Kitchen' }, ADDRESS).id, 'met-0042');
  assert.deepEqual(identityOf({ hostname: 'meticulousDev' }, ADDRESS), {
    id: 'meticulousdev',
    name: 'meticulousDev',
    serial: '',
    hostname: 'meticulousDev',
  });
});
