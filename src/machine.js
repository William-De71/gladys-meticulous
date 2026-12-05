// -----------------------------------------------------------------------------
// What the integration knows of one machine, folded from the live frames.
//
// A shot, as the firmware runs it (the `status` frames):
//   state "brewing", stage "heating"       the water heats up;
//   stage "click to start"                 hot, waits for a push on the dial
//                                          (or the start action);
//   extracting: true, stage = profile stage the coffee flows;
//   stage "retracting", "closing valve"    the piston goes back;
//   state "idle"                           done.
// A brewing session ended before any extraction (stopped while heating) is
// not a shot.
//
// `applyStatus` returns the transitions the scene triggers fire on:
// `shot_started` (extraction begins), `ready` (waits for the push), and
// `shot_ended` (back to idle after an extraction, with the live summary: the
// saved shot is read from the history afterwards).
// -----------------------------------------------------------------------------

const STAGES = {
  HEATING: 'heating',
  READY: 'click to start',
  POUR_WATER: 'pour water and click to continue',
  RETRACTING: 'retracting',
  CLOSING_VALVE: 'closing valve',
};

/** The statuses the integration names (feature text, widget). */
const STATUSES = [
  'offline',
  'idle',
  'preheating',
  'heating',
  'ready',
  'pour_water',
  'extracting',
  'finishing',
  'brewing',
  'purging',
  'homing',
];

/**
 * @description A reading of the firmware: a finite number, else null
 * ("NaN" for a failed sensor, null for an infinite one).
 * @param {unknown} value - The reading.
 * @returns {number|null} The number.
 */
const reading = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/**
 * @description A new machine model.
 * @param {object} identity - `{ key, id, name, host, port, serial }`.
 * @returns {object} The model.
 */
function createModel(identity) {
  return {
    ...identity,
    connected: false,
    everConnected: false,
    disconnectedAt: null,
    error: null,
    // Live values (status frames).
    state: null,
    stage: null,
    extracting: false,
    pressure: null,
    flow: null,
    weight: null,
    temperature: null,
    profileName: null,
    profileId: null,
    preheatRemaining: 0,
    // The brewing session under way.
    session: null,
    // REST values.
    profiles: [],
    lastShot: null,
    totalShots: null,
    info: null,
  };
}

/**
 * @description The status the integration names, from the live values.
 * @param {object} model - The machine.
 * @returns {string} One of STATUSES.
 */
function statusOf(model) {
  if (!model.connected || !model.state) return 'offline';
  const stage = String(model.stage ?? '').toLowerCase();
  switch (model.state) {
    case 'purge':
      return 'purging';
    case 'home':
      return 'homing';
    case 'brewing':
      if (model.extracting) return 'extracting';
      if (stage === STAGES.HEATING) return 'heating';
      if (stage === STAGES.READY) return 'ready';
      if (stage === STAGES.POUR_WATER) return 'pour_water';
      if (stage === STAGES.RETRACTING || stage === STAGES.CLOSING_VALVE) return 'finishing';
      return 'brewing';
    default:
      return model.preheatRemaining > 0 ? 'preheating' : 'idle';
  }
}

/**
 * @description Fold a `status` frame into the model.
 * @param {object} model - The machine (changed in place).
 * @param {object} frame - The `status` payload.
 * @param {number} now - The time, in ms.
 * @returns {Array<{type: string, shot?: object}>} The transitions.
 */
function applyStatus(model, frame, now) {
  if (!frame || typeof frame !== 'object') return [];
  const events = [];
  const before = { state: model.state, stage: model.stage, extracting: model.extracting };
  const sensors = frame.sensors ?? {};
  model.state = typeof frame.state === 'string' ? frame.state : model.state;
  model.stage = typeof frame.name === 'string' ? frame.name : null;
  model.extracting = frame.extracting === true;
  model.pressure = reading(sensors.p);
  model.flow = reading(sensors.f);
  model.weight = reading(sensors.w);
  model.temperature = reading(sensors.t) ?? model.temperature;
  if (typeof frame.loaded_profile === 'string') model.profileName = frame.loaded_profile;
  if (typeof frame.id === 'string') model.profileId = frame.id;

  const brewing = model.state === 'brewing';
  if (brewing && !model.session) {
    model.session = {
      startedAt: now,
      extractedAt: null,
      profile: model.profileName ?? '',
      maxPressure: 0,
      weight: null,
      profileTime: 0,
    };
  }
  const session = model.session;
  if (session && brewing) {
    if (model.extracting) {
      if (session.extractedAt === null) {
        session.extractedAt = now;
        events.push({ type: 'shot_started' });
      }
      if (model.pressure !== null)
        session.maxPressure = Math.max(session.maxPressure, model.pressure);
      if (model.weight !== null) session.weight = model.weight;
      if (Number.isFinite(frame.profile_time)) session.profileTime = frame.profile_time;
    }
    const stage = String(model.stage ?? '').toLowerCase();
    if (stage === STAGES.READY && String(before.stage ?? '').toLowerCase() !== STAGES.READY) {
      events.push({ type: 'ready' });
    }
  }
  if (session && !brewing) {
    model.session = null;
    if (session.extractedAt !== null) {
      events.push({
        type: 'shot_ended',
        shot: {
          profile: session.profile || model.profileName || '',
          weight: session.weight,
          duration:
            session.profileTime > 0
              ? session.profileTime / 1000
              : (now - session.extractedAt) / 1000,
          maxPressure: session.maxPressure,
          at: now,
        },
      });
    }
  }
  return events;
}

/**
 * @description A shot of the history (GET /history/last) as the integration
 * uses it: summary and curve.
 * @param {object|null} entry - The history entry.
 * @returns {object|null} `{ id, profile, at, weight, duration, maxPressure,
 *   targetWeight, curve: [{ ms, pressure, flow, weight }] }`.
 */
function parseShot(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const points = Array.isArray(entry.data) ? entry.data : [];
  const curve = points
    .map((point) => ({
      ms: reading(point?.time),
      pressure: reading(point?.shot?.pressure),
      flow: reading(point?.shot?.flow),
      weight: reading(point?.shot?.weight),
    }))
    .filter((point) => point.ms !== null);
  const last = curve.at(-1);
  const weights = curve.map((p) => p.weight).filter((w) => w !== null);
  const pressures = curve.map((p) => p.pressure).filter((p) => p !== null);
  const time = reading(entry.time);
  return {
    id: String(entry.id ?? entry.db_key ?? ''),
    profile: String(entry.profile?.name ?? entry.name ?? ''),
    // `time` is in seconds since the epoch.
    at: time !== null ? Math.round(time * 1000) : null,
    weight: weights.length ? weights.at(-1) : null,
    duration: last ? last.ms / 1000 : null,
    maxPressure: pressures.length ? Math.max(...pressures) : null,
    targetWeight: reading(entry.profile?.final_weight),
    rating: typeof entry.rating === 'string' ? entry.rating : null,
    curve,
  };
}

/**
 * @description The identity of a machine, from GET /machine.
 * @param {object} info - The answer.
 * @param {{host: string, port: number}} address - Where it answered.
 * @returns {{id: string, name: string, serial: string, hostname: string}} Its identity.
 */
function identityOf(info, address) {
  const serial = String(info?.serial ?? '').trim();
  const hostname = String(info?.hostname ?? '').trim();
  // The serial is printed on the machine and never changes; a machine
  // without one (a development board) falls back to its hostname.
  const id = (serial || hostname || `${address.host}-${address.port}`)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const name = String(info?.name ?? '').trim() || hostname || 'Meticulous';
  return { id, name, serial, hostname };
}

export { STAGES, STATUSES, reading, createModel, statusOf, applyStatus, parseShot, identityOf };
