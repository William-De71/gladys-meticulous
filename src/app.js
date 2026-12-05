// -----------------------------------------------------------------------------
// The Meticulous integration: every handler, registered on a Gladys client.
//
//   - discovery: the addresses typed in the configuration, the machines found
//     before (/data), those of the devices already created and, when
//     discovery is on, those Gladys finds by mDNS (`_meticulous._tcp`); each
//     address answering GET /api/v1/machine is a machine, keyed by its serial
//     number;
//   - live: one Socket.IO connection per machine (it reconnects by itself);
//     the `status` frames arrive several times a second, the states are
//     published when the status changes, else every 5 s during a shot and
//     every 60 s at rest (publishChangedStates drops the unchanged ones);
//   - REST: the profiles, the last shot and the statistics, read when the
//     socket connects, after each shot and when the profiles change;
//   - scene triggers on the transitions seen live (events.js);
//   - starting a shot or a purge needs "Allow starting a shot": off by
//     default. Preheat, stop, tare and loading a profile are always allowed.
//
// Transport: local (the machines of the network). index.js only creates the
// SDK client; the tests drive this module with the fake Gladys of the SDK, a
// fake REST machine and fake sockets.
// -----------------------------------------------------------------------------

import { logger as sdkLogger } from '@gladysassistant/integration-sdk';
import {
  normalizeConfig,
  readLanguage,
  guessLanguage,
  resolveTimezone,
  INTERNAL_KEYS,
  AUTO_LANGUAGE,
} from './config.js';
import { createMeticulousApi, DEFAULT_PORT } from './meticulous-api.js';
import { createLive } from './live.js';
import { createModel, statusOf, applyStatus, parseShot, identityOf, reading } from './machine.js';
import { buildDevice, buildStates, idsOf, machineName, FEATURE_KEYS } from './device.js';
import { TRIGGERS, SCENE_ACTIONS, CONNECTION, shotData, common, clip } from './events.js';
import {
  WIDGETS,
  WIDGET_ACTIONS,
  buildMachineWidget,
  buildLastShotWidget,
  buildProfilesWidget,
} from './widgets.js';
import { createState, DEFAULT_PATH } from './state.js';
import { t, all, isLanguage } from './i18n.js';

const ACTIONS = { TEST: 'test_connection' };
const MDNS_SERVICE = '_meticulous._tcp';
const TICK_MS = 5000;
// The states of a machine: at most this often during a shot, and at rest.
const BREWING_PUBLISH_MS = 5000;
const IDLE_PUBLISH_MS = 60 * 1000;
// A machine silent this long is "lost" (Wi-Fi blips, a restart of the backend).
const LOST_GRACE_MS = 90 * 1000;
// While a machine is missing, look for it again this often.
const REDISCOVERY_MS = 10 * 60 * 1000;
// The backend writes the shot to its history once the piston is back.
const SHOT_SAVE_WAIT_MS = 3000;
const SHOT_READ_TRIES = 3;
const SCAN_SECONDS = 5;
// requestWidgetRefresh: at most once every 10 s per widget.
const WIDGET_REFRESH_GAP_MS = 10 * 1000;
// publishChangedStates also re-sends an unchanged value this old.
const HEARTBEAT_MS = 30 * 60 * 1000;

const addressKey = (address) => `${address.host}:${address.port}`;
const paramOf = (device, name) => (device.params ?? []).find((param) => param.name === name)?.value;
const normalize = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();

/**
 * @description An error a user reads: refused because of the configuration.
 */
class BrewingOffError extends Error {
  constructor() {
    super('Starting a shot from Gladys is off ("Allow starting a shot")');
    this.name = 'BrewingOffError';
  }
}

/**
 * @description Register every handler of the integration on a Gladys client.
 * @param {object} gladys - A GladysIntegration (or the fake Gladys of the SDK).
 * @param {object} [options] - Options.
 * @param {object} [options.api] - A REST client (tests).
 * @param {object} [options.live] - A socket connector (tests).
 * @param {Function} [options.now] - `() => ms` (tests).
 * @param {Function} [options.sleep] - `(ms) => Promise` (tests).
 * @param {string|null} [options.statePath] - File of the state (null: memory).
 * @param {number} [options.tickMs] - Clock period, 0 for none (tests).
 * @param {string} [options.timezone] - IANA timezone (language guess).
 * @param {object} [options.logger] - Logger.
 * @returns {object} Handles for the tests.
 */
function createApp(
  gladys,
  {
    api = createMeticulousApi(),
    live = createLive(),
    now = () => Date.now(),
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    statePath = DEFAULT_PATH,
    tickMs = TICK_MS,
    timezone = resolveTimezone(),
    logger = sdkLogger,
  } = {},
) {
  const state = createState({ path: statePath, logger });
  let config = normalizeConfig({});
  let language = null;
  // device external id -> model (machine.js) + { sockets bookkeeping }
  const models = new Map();
  // device external id -> socket handle
  const sockets = new Map();
  let lastDiscovery = null;
  let lastStatus = null;
  let lastDiscoveryRunAt = -Infinity;
  let discovering = null;
  let timer = null;
  const pending = new Set();
  const widgetRefreshedAt = new Map();

  const textLanguage = () =>
    config.language !== AUTO_LANGUAGE ? config.language : (language ?? guessLanguage(timezone));
  const createdIds = () => new Set((gladys.devices ?? []).map((device) => device.external_id));
  const list = () => [...models.values()];
  const address = (model) => ({ host: model.host, port: model.port });

  /**
   * @description Keep a promise for `idle()` (tests), and log its failure.
   * @param {Promise<unknown>} promise - The work.
   * @param {string} what - What it does.
   */
  function track(promise, what) {
    const tracked = Promise.resolve(promise)
      .catch((err) => logger.warn(`${what} failed: ${err?.message ?? err}`))
      .finally(() => pending.delete(tracked));
    pending.add(tracked);
  }

  // --- Publishing ---------------------------------------------------------------

  /** @description Offer every machine on the Discovery screen. */
  async function publishDiscovery({ force = false } = {}) {
    if (!gladys.connected) return;
    const devices = list().map((model) => buildDevice(gladys, model, textLanguage()));
    const signature = JSON.stringify(devices);
    if (!force && signature === lastDiscovery) return;
    try {
      await gladys.publishDiscoveredDevices(devices);
      lastDiscovery = signature;
    } catch (err) {
      logger.error('Unable to publish the discovered devices', err);
    }
  }

  /**
   * @description Publish the changed states of a machine the user created.
   * @param {object} model - The machine.
   */
  async function publishStates(model) {
    model.publishedAt = now();
    model.statusPublished = statusOf(model);
    model.dirty = false;
    if (!gladys.connected || !createdIds().has(model.key)) return;
    const states = buildStates(gladys, model, textLanguage(), FEATURE_KEYS);
    if (states.length === 0) return;
    try {
      await gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
    } catch (err) {
      logger.error('Unable to publish the states', err);
    }
  }

  /**
   * @description Publish now when the status changed, else when due.
   * @param {object} model - The machine.
   */
  function maybePublish(model) {
    model.dirty = true;
    const status = statusOf(model);
    const gap = model.state === 'brewing' ? BREWING_PUBLISH_MS : IDLE_PUBLISH_MS;
    if (status !== model.statusPublished || now() - (model.publishedAt ?? 0) >= gap) {
      track(publishStates(model), 'Publishing the states');
      if (status !== model.statusPublished) refreshWidgets();
    }
  }

  /** @description Ask Gladys to fetch the widgets again (10 s apart at least). */
  function refreshWidgets() {
    if (!gladys.connected) return;
    Object.values(WIDGETS).forEach((key) => {
      const last = widgetRefreshedAt.get(key) ?? -Infinity;
      if (now() - last < WIDGET_REFRESH_GAP_MS) return;
      widgetRefreshedAt.set(key, now());
      try {
        gladys.requestWidgetRefresh(key);
      } catch (err) {
        logger.warn(`Unable to refresh the widget ${key}: ${err.message}`);
      }
    });
  }

  /** @description Show the state in the Configuration screen. */
  async function reportStatus() {
    const connected = list().filter((model) => model.connected).length;
    const status =
      models.size === 0
        ? { connected: false, message: all('statusNoMachine') }
        : connected === 0
          ? { connected: false, message: all('statusNoneConnected', { machines: models.size }) }
          : { connected: true, message: all('statusOk', { connected, machines: models.size }) };
    const signature = JSON.stringify(status);
    if (!gladys.connected || signature === lastStatus) return;
    lastStatus = signature;
    try {
      await gladys.setConnectionStatus(status.connected, status.message);
    } catch (err) {
      lastStatus = null;
      logger.error('Unable to report the status', err);
    }
  }

  /**
   * @description Fire a scene event for a created machine; a refusal is logged.
   * @param {object} model - The machine.
   * @param {string} key - The trigger.
   * @param {object} data - Its data (device and machine added).
   */
  async function fire(model, key, data = {}) {
    if (!gladys.connected || !createdIds().has(model.key)) return;
    try {
      await gladys.publishSceneEvent(key, { ...common(model.key, model), ...data });
    } catch (err) {
      logger.warn(`Scene event ${key} refused: ${err.message}`);
    }
  }

  // --- REST readings ------------------------------------------------------------

  /** @description The profiles of a machine. */
  async function readProfiles(model) {
    model.profiles = await api.profiles(address(model));
  }

  /** @description The last shot and the statistics of a machine. */
  async function readHistory(model) {
    const shot = parseShot(await api.lastShot(address(model)));
    if (shot) model.lastShot = shot;
    const stats = await api.stats(address(model)).catch(() => null);
    if (stats) {
      model.totalShots = stats.total;
      model.shotsByProfile = stats.byProfile;
    }
  }

  /** @description Everything REST knows, when the socket connects. */
  async function readAll(model) {
    await readProfiles(model).catch((err) =>
      logger.warn(`Profiles of ${model.name}: ${err.message}`),
    );
    await readHistory(model).catch((err) =>
      logger.warn(`History of ${model.name}: ${err.message}`),
    );
    await publishStates(model);
    refreshWidgets();
  }

  /**
   * @description After a shot: wait for the backend to save it, read it, fire
   * shot_finished with the saved values (the live ones when it never shows).
   * @param {object} model - The machine.
   * @param {object} liveShot - The summary of the live frames.
   */
  async function finishShot(model, liveShot) {
    const previous = model.lastShot?.id ?? null;
    let saved = null;
    for (let attempt = 0; attempt < SHOT_READ_TRIES && !saved; attempt += 1) {
      await sleep(SHOT_SAVE_WAIT_MS);
      const shot = parseShot(await api.lastShot(address(model)).catch(() => null));
      if (shot && shot.id !== previous) saved = shot;
    }
    if (saved) {
      model.lastShot = saved;
    } else {
      logger.warn(`The shot of ${model.name} is not in its history: using the live values`);
      model.lastShot = { id: null, targetWeight: null, rating: null, curve: [], ...liveShot };
    }
    const stats = await api.stats(address(model)).catch(() => null);
    if (stats) {
      model.totalShots = stats.total;
      model.shotsByProfile = stats.byProfile;
    }
    logger.info(
      `Shot on ${model.name}: ${model.lastShot.weight ?? '?'} g, ${model.lastShot.duration ?? '?'} s`,
    );
    await fire(model, TRIGGERS.SHOT_FINISHED, shotData(model.lastShot, textLanguage()));
    await publishStates(model);
    refreshWidgets();
  }

  // --- Live ---------------------------------------------------------------------

  /**
   * @description The handlers of the socket of a machine.
   * @param {object} model - The machine.
   * @returns {object} The handlers.
   */
  function handlersOf(model) {
    return {
      connect() {
        const wasLost = model.lostFired;
        model.connected = true;
        model.everConnected = true;
        model.disconnectedAt = null;
        model.lostFired = false;
        model.session = null;
        logger.info(`Connected to ${model.name} (${addressKey(model)})`);
        if (wasLost)
          track(fire(model, TRIGGERS.CONNECTION_CHANGED, { state: CONNECTION.BACK }), 'Event');
        track(readAll(model), `Reading ${model.name}`);
        track(reportStatus(), 'Status');
      },
      disconnect(reason) {
        if (!model.connected && model.disconnectedAt !== null) return;
        model.connected = false;
        model.disconnectedAt = now();
        model.error = reason;
        model.session = null;
        logger.info(`Disconnected from ${model.name}: ${reason}`);
        refreshWidgets();
        track(reportStatus(), 'Status');
      },
      status(frame) {
        const events = applyStatus(model, frame, now());
        for (const event of events) {
          if (event.type === 'shot_started') {
            track(
              fire(model, TRIGGERS.SHOT_STARTED, { profile: clip(model.profileName, 200) }),
              'Event',
            );
          } else if (event.type === 'ready') {
            track(fire(model, TRIGGERS.READY, { profile: clip(model.profileName, 200) }), 'Event');
          } else if (event.type === 'shot_ended') {
            track(finishShot(model, event.shot), `The shot of ${model.name}`);
          }
        }
        maybePublish(model);
      },
      heater_status(seconds) {
        model.preheatRemaining = Math.max(0, reading(seconds) ?? 0);
        maybePublish(model);
      },
      notification({ message }) {
        logger.info(`Message of ${model.name}: ${message}`);
        track(fire(model, TRIGGERS.MESSAGE, { message: clip(message, 500) }), 'Event');
      },
      profile(payload) {
        // A profile was saved, deleted or loaded: the list (and the name of
        // the loaded one) may have changed.
        if (payload?.change !== 'load') {
          track(
            readProfiles(model).then(() => refreshWidgets()),
            `Profiles of ${model.name}`,
          );
        }
      },
    };
  }

  /**
   * @description Open (or move) the socket of a machine.
   * @param {object} model - The machine.
   */
  function openSocket(model) {
    const existing = sockets.get(model.key);
    if (existing && existing.address === addressKey(model)) return;
    existing?.handle.close();
    sockets.set(model.key, {
      address: addressKey(model),
      handle: live.open(address(model), handlersOf(model)),
    });
  }

  // --- Discovery ----------------------------------------------------------------

  /**
   * @description The machines Gladys finds by mDNS.
   * @returns {Promise<Array<{host: string, port: number}>>} Their addresses.
   */
  async function scanMdns() {
    try {
      const services = await gladys.scanNetwork('mdns', { timeoutSeconds: SCAN_SECONDS });
      const found = (services ?? [])
        .map((service) => {
          const addresses = (service.addresses ?? []).filter(Boolean);
          const host = addresses.find((a) => !a.includes(':')) ?? addresses[0] ?? service.host;
          return {
            host: String(host ?? '').toLowerCase(),
            port: Number(service.port) || DEFAULT_PORT,
          };
        })
        .filter((found) => found.host);
      logger.info(`mDNS discovery: ${found.length} machine(s)`);
      return found;
    } catch (err) {
      logger.warn(`mDNS discovery failed: ${err.message}`);
      return [];
    }
  }

  /**
   * @description Where the machines may be: typed, kept, created, found.
   * @param {Array<{host: string, port: number}>} found - Found by mDNS.
   * @returns {Map<string, {host: string, port: number}>} The candidates.
   */
  function candidates(found) {
    const result = new Map();
    const add = (entry) => {
      if (entry?.host && entry.port)
        result.set(addressKey(entry), { host: entry.host, port: Number(entry.port) });
    };
    config.machines.forEach(add);
    state.machines().forEach(add);
    for (const device of gladys.devices ?? []) {
      add({
        host: paramOf(device, 'METICULOUS_HOST'),
        port: Number(paramOf(device, 'METICULOUS_PORT')),
      });
    }
    found.forEach(add);
    return result;
  }

  /**
   * @description Add or update the model of a machine that answered.
   * @param {object} info - GET /machine.
   * @param {{host: string, port: number}} where - Its address.
   * @returns {object} The model.
   */
  function upsertModel(info, where) {
    const identity = identityOf(info, where);
    const key = idsOf(gladys, identity.id).device;
    let model = models.get(key);
    if (!model) {
      model = createModel({ key, ...identity, host: where.host, port: where.port });
      models.set(key, model);
    } else {
      Object.assign(model, {
        name: identity.name,
        serial: identity.serial,
        host: where.host,
        port: where.port,
      });
    }
    model.info = info;
    state.setMachine(key, {
      id: identity.id,
      name: identity.name,
      host: where.host,
      port: where.port,
      serial: identity.serial,
      seenAt: now(),
    });
    return model;
  }

  /**
   * @description Find the machines and open their sockets.
   * @param {object} [options] - Options.
   * @param {boolean} [options.scan] - Ask Gladys for an mDNS scan.
   * @returns {Promise<void>} Done.
   */
  function discover({ scan = false } = {}) {
    if (discovering) return discovering;
    discovering = (async () => {
      lastDiscoveryRunAt = now();
      const found = scan && config.discovery ? await scanMdns() : [];
      // A machine already connected keeps its address.
      const connected = new Set(
        list()
          .filter((m) => m.connected)
          .map((m) => addressKey(m)),
      );
      for (const [key, where] of candidates(found)) {
        if (connected.has(key)) continue;
        try {
          const model = upsertModel(await api.machine(where), where);
          connected.add(addressKey(model));
        } catch (err) {
          logger.debug?.(`No machine at ${key}: ${err.message}`);
        }
      }
      // The machines of /data and of the devices are kept even when they do
      // not answer now (switched off): their socket waits for them.
      for (const kept of state.machines()) {
        if (!models.has(kept.key) && kept.id && kept.host) {
          models.set(kept.key, createModel({ ...kept, key: kept.key }));
        }
      }
      list().forEach(openSocket);
      state.save();
      await publishDiscovery();
      await reportStatus();
    })().finally(() => {
      discovering = null;
    });
    return discovering;
  }

  /** @description The 5 s clock: due states, lost machines, rediscovery. */
  async function tick() {
    for (const model of list()) {
      const gap = model.state === 'brewing' ? BREWING_PUBLISH_MS : IDLE_PUBLISH_MS;
      if (model.dirty && now() - (model.publishedAt ?? 0) >= gap) await publishStates(model);
      if (
        !model.connected &&
        model.everConnected &&
        !model.lostFired &&
        model.disconnectedAt !== null &&
        now() - model.disconnectedAt >= LOST_GRACE_MS
      ) {
        model.lostFired = true;
        await fire(model, TRIGGERS.CONNECTION_CHANGED, {
          state: CONNECTION.LOST,
          error: clip(model.error, 300),
        });
        await publishStates(model);
      }
    }
    const missing = models.size === 0 || list().some((model) => !model.connected);
    if (missing && now() - lastDiscoveryRunAt >= REDISCOVERY_MS) {
      await discover({ scan: config.discovery });
    }
  }

  // --- Commands -----------------------------------------------------------------

  /**
   * @description The machine of a scene action or a widget.
   * @param {string} [key] - A device external id (empty: the first machine).
   * @returns {object} The machine.
   */
  function machineOf(key) {
    if (key) {
      const model = models.get(String(key));
      if (!model) throw new Error(`Unknown Meticulous machine: ${key}`);
      return model;
    }
    const model = list().find((m) => m.connected) ?? list()[0];
    if (!model) throw new Error('No Meticulous machine known yet');
    return model;
  }

  /**
   * @description Send an action to a machine.
   * @param {object} model - The machine.
   * @param {string} action - start, stop, tare, preheat, purge…
   */
  async function command(model, action) {
    if (['start', 'purge', 'continue'].includes(action) && !config.allowBrewing) {
      throw new BrewingOffError();
    }
    logger.info(`${action} on ${model.name}`);
    await api.action(address(model), action);
  }

  /**
   * @description Start a shot: "continue" when the machine waits for the push.
   * @param {object} model - The machine.
   */
  const startShot = (model) => command(model, statusOf(model) === 'ready' ? 'continue' : 'start');

  /**
   * @description Load a profile by id or name.
   * @param {object} model - The machine.
   * @param {string} wanted - The id, the name, or the beginning of a name.
   * @returns {Promise<object>} The profile loaded.
   */
  async function loadProfile(model, wanted) {
    if (model.profiles.length === 0) await readProfiles(model);
    const query = normalize(wanted);
    const profile =
      model.profiles.find((p) => p.id === String(wanted).trim()) ??
      model.profiles.find((p) => normalize(p.name) === query) ??
      model.profiles.find((p) => query && normalize(p.name).startsWith(query)) ??
      model.profiles.find((p) => query && normalize(p.name).includes(query));
    if (!profile) {
      const error = new Error(`No profile "${wanted}" on ${model.name}`);
      error.unknownProfile = true;
      throw error;
    }
    logger.info(`Loading "${profile.name}" on ${model.name}`);
    await api.loadProfile(address(model), profile.id);
    model.profileName = profile.name;
    model.profileId = profile.id;
    maybePublish(model);
    refreshWidgets();
    return profile;
  }

  // --- Scene actions ------------------------------------------------------------

  const simple =
    (action) =>
    async (fields = {}) => {
      await command(machineOf(fields.device), action);
    };
  gladys.onSceneAction(SCENE_ACTIONS.PREHEAT, simple('preheat'));
  gladys.onSceneAction(SCENE_ACTIONS.STOP, simple('stop'));
  gladys.onSceneAction(SCENE_ACTIONS.TARE, simple('tare'));
  gladys.onSceneAction(SCENE_ACTIONS.PURGE, simple('purge'));
  gladys.onSceneAction(SCENE_ACTIONS.START, async (fields = {}) => {
    await startShot(machineOf(fields.device));
  });
  gladys.onSceneAction(SCENE_ACTIONS.LOAD_PROFILE, async (fields = {}) => {
    const profile = await loadProfile(machineOf(fields.device), String(fields.profile ?? ''));
    return { profile_name: clip(profile.name, 200) };
  });
  gladys.onSceneAction(SCENE_ACTIONS.LAST_SHOT, async (fields = {}) => {
    const model = machineOf(fields.device);
    if (model.connected) await readHistory(model).catch(() => {});
    const shot = model.lastShot;
    if (!shot) {
      return {
        found: false,
        profile: '',
        weight_g: null,
        duration_s: null,
        max_pressure_bar: null,
        minutes_ago: null,
        summary: t('noShot', textLanguage()),
      };
    }
    return {
      found: true,
      ...shotData(shot, textLanguage()),
      minutes_ago: shot.at ? Math.max(0, Math.round((now() - shot.at) / 60000)) : null,
    };
  });

  // --- Configuration button -----------------------------------------------------

  gladys.onAction(ACTIONS.TEST, async () => {
    await discover({ scan: config.discovery });
    const lines = [];
    const reached = new Set();
    for (const model of list()) {
      reached.add(addressKey(model));
      lines.push((lang) =>
        t('testLine', lang, {
          machine: machineName(model),
          address: addressKey(model),
          status: t(`status_${statusOf(model)}`, lang),
          profiles: model.profiles.length,
          shots: model.totalShots ?? '—',
        }),
      );
    }
    for (const [key, where] of candidates([])) {
      if (reached.has(key)) continue;
      const error = await api.machine(where).then(
        () => null,
        (err) => err.message,
      );
      if (error)
        lines.push((lang) =>
          t('testUnreachable', lang, { address: key, error: error.slice(0, 120) }),
        );
    }
    if (lines.length === 0) return all('statusNoMachine');
    return all((lang) => lines.map((line) => line(lang)).join('\n'));
  });

  // --- Widgets ------------------------------------------------------------------

  /**
   * @description Remember the language of a widget request.
   * @param {string} lang - The language.
   */
  function rememberLanguage(lang) {
    if (!isLanguage(lang) || lang === language) return;
    const before = textLanguage();
    language = lang;
    gladys
      .setConfig({ [INTERNAL_KEYS.language]: lang })
      .catch((err) => logger.warn(`Unable to store the language: ${err.message}`));
    if (textLanguage() !== before) {
      track(publishDiscovery(), 'Discovery');
      list().forEach((model) => track(publishStates(model), 'States'));
    }
  }

  /**
   * @description The machine of a widget (its setting, else the first).
   * @param {object} [settings] - The widget settings.
   * @returns {object|null} The machine.
   */
  function widgetMachine(settings) {
    const key = settings?.machine;
    if (key && models.has(key)) return models.get(key);
    return list().find((m) => m.connected) ?? list()[0] ?? null;
  }

  gladys.onWidgetGet(WIDGETS.MACHINE, async ({ language: lang, units, settings } = {}) => {
    rememberLanguage(lang);
    return buildMachineWidget({
      model: widgetMachine(settings),
      allowBrewing: config.allowBrewing,
      language: isLanguage(lang) ? lang : textLanguage(),
      units,
      now: now(),
    });
  });

  gladys.onWidgetGet(WIDGETS.LAST_SHOT, async ({ language: lang, settings } = {}) => {
    rememberLanguage(lang);
    return buildLastShotWidget({
      model: widgetMachine(settings),
      language: isLanguage(lang) ? lang : textLanguage(),
      now: now(),
    });
  });

  gladys.onWidgetGet(WIDGETS.PROFILES, async ({ language: lang, settings } = {}) => {
    rememberLanguage(lang);
    return buildProfilesWidget({
      model: widgetMachine(settings),
      language: isLanguage(lang) ? lang : textLanguage(),
    });
  });

  /**
   * @description The buttons of the widgets.
   * @param {string} actionKey - The button.
   * @param {object} [params] - `{ machine }`, as the content declared it.
   * @param {object} [context] - `{ settings, values }`.
   * @returns {Promise<object>} The toast.
   */
  async function widgetAction(actionKey, params = {}, context = {}) {
    let model;
    try {
      model = machineOf(params.machine ?? context.settings?.machine);
      const values = { machine: machineName(model) };
      switch (actionKey) {
        case WIDGET_ACTIONS.PREHEAT:
          await command(model, 'preheat');
          return all('toastPreheat', values);
        case WIDGET_ACTIONS.TARE:
          await command(model, 'tare');
          return all('toastTare', values);
        case WIDGET_ACTIONS.START:
          await startShot(model);
          return all('toastStart', values);
        case WIDGET_ACTIONS.STOP:
          await command(model, 'stop');
          return all('toastStop', values);
        case WIDGET_ACTIONS.LOAD_PROFILE: {
          const wanted = context.values?.profile;
          if (!wanted) throw new Error('No profile chosen');
          const profile = await loadProfile(model, wanted);
          return all('toastLoaded', { ...values, profile: profile.name.slice(0, 60) });
        }
        default:
          throw new Error(`Unknown button ${actionKey}`);
      }
    } catch (err) {
      if (String(err.message).startsWith('Unknown button')) throw err;
      logger.warn(`Widget action ${actionKey} failed: ${err.message}`);
      if (err instanceof BrewingOffError) return all('toastBrewingOff');
      if (err.unknownProfile) {
        return all('toastUnknownProfile', {
          profile: String(context.values?.profile ?? '').slice(0, 60),
          machine: model ? machineName(model) : '',
        });
      }
      return all((lang) => t('toastFailed', lang, { error: err.message.slice(0, 120) }));
    }
  }
  Object.values(WIDGETS).forEach((key) => gladys.onWidgetAction(key, widgetAction));

  // --- Devices and configuration --------------------------------------------------

  gladys.onSetValue(async (device, feature) => {
    throw new Error(`Read-only feature: ${feature.external_id}`);
  });

  gladys.onScanRequest(async () => {
    await discover({ scan: true });
    await publishDiscovery({ force: true });
  });

  gladys.onDeviceCreated(async (device) => {
    const model = models.get(device.external_id);
    if (!model) return;
    // States sent before the device existed were dropped by Gladys.
    await publishStates(model);
    refreshWidgets();
  });

  gladys.onDeviceUpdated(async (device) => {
    const model = models.get(device.external_id);
    if (model) await publishStates(model);
  });

  gladys.onConfigUpdated(async (raw) => {
    const previous = { ...config, language: textLanguage() };
    config = normalizeConfig(raw);
    language = readLanguage(raw, language);
    if (textLanguage() !== previous.language) {
      await publishDiscovery();
      for (const model of list()) await publishStates(model);
    }
    if (
      JSON.stringify(config.machines) !== JSON.stringify(previous.machines) ||
      (config.discovery && !previous.discovery)
    ) {
      await discover({ scan: config.discovery });
    }
    refreshWidgets();
  });

  gladys.on('connected', async () => {
    const raw = gladys.config ?? {};
    config = normalizeConfig(raw);
    language = readLanguage(raw, language);
    lastStatus = null;
    lastDiscovery = null;
    const startup = discover({ scan: config.discovery });
    track(startup, 'Discovery');
    await startup;
    if (tickMs > 0 && timer === null) {
      timer = setInterval(() => track(tick(), 'Tick'), tickMs);
      timer.unref?.();
    }
  });

  const stop = () => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    for (const { handle } of sockets.values()) handle.close();
    sockets.clear();
  };

  gladys.handleShutdown(async (signal) => {
    logger.info(`Received ${signal} -> graceful shutdown`);
    stop();
    state.save();
  });

  return {
    tick,
    stop,
    state,
    discover,
    models: () => list(),
    model: (key) => models.get(key) ?? null,
    idle: async () => {
      while (pending.size > 0 || discovering) {
        await Promise.all([...pending, discovering]);
      }
    },
  };
}

export {
  ACTIONS,
  MDNS_SERVICE,
  TICK_MS,
  BREWING_PUBLISH_MS,
  IDLE_PUBLISH_MS,
  LOST_GRACE_MS,
  REDISCOVERY_MS,
  SHOT_SAVE_WAIT_MS,
  TRIGGERS,
  createApp,
};
