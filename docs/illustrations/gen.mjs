// Widget contents for the generated illustrations, built by the real code of
// the integration: the app itself (src/app.js) and the real REST client,
// wired to the fake Gladys of the SDK, the made-up machine and the fake
// sockets of the tests (test/helpers/machine.js), on a made-up Saturday
// morning, 5 December 2026 at 8:30 in Paris: a shot pulled at 8:18, the
// machine preheated again. Never real data.
// Written as JSON for render.js: node gen.mjs <repo> <out.json>

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [repo, out] = process.argv.slice(2);
const load = (file) => import(pathToFileURL(join(repo, file)).href);
const { createApp } = await load('src/app.js');
const { createMeticulousApi } = await load('src/meticulous-api.js');
const { LANGUAGES } = await load('src/i18n.js');
const { fakeMachine, fakeLive, frame, shotEntry, ADDRESS } = await load('test/helpers/machine.js');
const { createFakeGladys } = await import(
  pathToFileURL(join(repo, 'node_modules/@gladysassistant/integration-sdk/lib/testing.js')).href
);

const manifest = JSON.parse(readFileSync(join(repo, 'gladys-assistant-integration.json'), 'utf8'));
const WIDGET_KEYS = ['machine', 'last_shot', 'profiles'];
const T0 = Date.parse('2026-12-05T07:30:00Z');

/**
 * @description One language: the three widgets.
 * @param {string} language - Language.
 * @returns {Promise<object>} The widget contents.
 */
async function contents(language) {
  const fetch = fakeMachine();
  fetch.machine.lastShot = shotEntry({
    id: 'shot-129',
    time: (T0 - 12 * 60 * 1000) / 1000,
    seconds: 29.4,
    weight: 37.8,
    peak: 8.9,
  });
  fetch.machine.profiles.push(
    {
      id: '1b2c3d4e-0000-4000-8000-000000000003',
      name: 'Kickstarter Turbo',
      author: 'Meticulous',
      temperature: 94,
      final_weight: 54,
    },
    {
      id: '1b2c3d4e-0000-4000-8000-000000000004',
      name: 'Filter 2.1',
      author: 'Meticulous',
      temperature: 92,
      final_weight: 200,
    },
  );
  const clock = { now: T0 };
  const live = fakeLive();
  const gladys = createFakeGladys({
    config: { allow_brewing: true, language, discovery: false, machines: ADDRESS.host },
  });
  const app = createApp(gladys, {
    api: createMeticulousApi({ fetch }),
    live,
    now: () => clock.now,
    sleep: async () => {},
    statePath: null,
    tickMs: 0,
    timezone: 'Europe/Paris',
  });
  await gladys.connect();
  await app.idle();
  const socket = live.sockets.at(-1);
  socket.emit('connect');
  await app.idle();
  socket.emit('status', frame({ t: 92.4, w: 0.3 }));
  socket.emit('heater_status', 1320);
  await app.idle();
  const result = {};
  for (const key of WIDGET_KEYS) {
    result[key] = (await gladys.fake.widgetGet(key, { language, settings: {} })).data.content;
  }
  await gladys.fake.shutdown();
  return result;
}

const all = {};
for (const language of LANGUAGES) {
  all[language] = await contents(language);
}

const card = (key) => {
  const widget = manifest.widgets.find((item) => item.key === key);
  return { icon: widget.icon, label: widget.label };
};
writeFileSync(
  out,
  JSON.stringify({
    contents: all,
    images: {},
    cards: Object.fromEntries(WIDGET_KEYS.map((key) => [key, card(key)])),
  }),
);
