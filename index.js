// -----------------------------------------------------------------------------
// Entry point of the Meticulous external integration.
//
// Brings the Meticulous espresso machines of the local network into Gladys,
// through the REST API and the Socket.IO events of their backend:
//   - devices: one per machine (status, loaded profile, water temperature,
//     pressure, scale, heater, last shot, shots made);
//   - scene triggers: shot started, ready to brew, shot finished, message of
//     the machine, connection lost or back;
//   - scene actions: preheat, load a profile, start a shot, stop, tare,
//     purge, read the last shot;
//   - dashboard widgets: machine, last shot, profiles.
//
// This file only wires the SDK client: the handlers are in src/app.js.
//
// Environment variables provided by the Gladys supervisor:
//   GLADYS_HOST_API_URL / GLADYS_INTEGRATION_TOKEN / GLADYS_INTEGRATION_SELECTOR
// The SDK reads them automatically: `new GladysIntegration()` is enough.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';
import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { createApp } from './src/app.js';
import { createMeticulousApi } from './src/meticulous-api.js';

const { version, homepage } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
);

const gladys = new GladysIntegration();
createApp(gladys, {
  api: createMeticulousApi({ userAgent: `gladys-meticulous/${version} (+${homepage})` }),
});

// --- Startup -----------------------------------------------------------------------
logger.info(`Starting the Meticulous integration ${version}...`);
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
