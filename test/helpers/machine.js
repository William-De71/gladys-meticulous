// A made-up Meticulous machine for the tests: a fetch answering like the REST
// API of the backend, and a socket connector the tests drive by hand. The
// payloads follow the contracts of meticulous-backend
// (bindings/socketio.d.ts, the API handlers); no network.

const ADDRESS = { host: '192.168.1.40', port: 80 };
const SERIAL = '0042';
const PROFILES = [
  {
    id: '05051ed3-9996-43e8-9da6-963f2b31d481',
    name: 'Italian',
    author: 'Meticulous',
    temperature: 90,
    final_weight: 36,
  },
  {
    id: '7c7a4e3d-1d7e-4b4c-9b62-4a1c2f0e9a10',
    name: 'Slow-Mo Blossom',
    author: 'Lance',
    temperature: 93,
    final_weight: 42,
  },
];

/**
 * @description The pressure of a made-up shot, at a ratio of its time.
 * @param {number} ratio - 0 to 1.
 * @param {number} peak - The peak pressure.
 * @returns {number} The pressure, in bar.
 */
function pressureAt(ratio, peak) {
  if (ratio < 0.2) return 2 * Math.min(1, ratio / 0.05);
  if (ratio < 0.3) return 2 + (peak - 2) * ((ratio - 0.2) / 0.1);
  if (ratio < 0.97) return peak - (peak * 0.3 * (ratio - 0.3)) / 0.67;
  return 0;
}

/**
 * @description A shot of the history, its curve every 100 ms.
 * @param {object} [options] - `{ id, time (s), seconds, weight, peak }`.
 * @returns {object} The entry of GET /history/last.
 */
function shotEntry({
  id = 'shot-1',
  time = 1796400000,
  seconds = 28,
  weight = 36.2,
  peak = 9.1,
} = {}) {
  const points = Math.round(seconds * 10);
  return {
    id,
    db_key: 1,
    time,
    file: null,
    name: 'Italian',
    profile: { id: PROFILES[0].id, name: 'Italian', final_weight: 36, temperature: 90 },
    data: Array.from({ length: points + 1 }, (_, i) => {
      const ratio = i / points;
      return {
        time: i * 100,
        status: 'Extraction',
        shot: {
          // Preinfusion at 2 bar, a ramp to the peak, a slow decline.
          pressure: Math.round(pressureAt(ratio, peak) * 100) / 100,
          flow: Math.round((ratio < 0.2 ? 4 * ratio : 0.6 + 2.2 * (ratio - 0.2)) * 100) / 100,
          weight: Math.round(weight * Math.max(0, (ratio - 0.15) / 0.85) * 10) / 10,
          temperature: 90,
          gravimetric_flow: 1.2,
        },
        sensors: {},
      };
    }),
  };
}

/**
 * @description A fake fetch serving one machine.
 * @param {object} [options] - Options.
 * @returns {Function & {calls: string[], machine: object}} The fetch.
 */
function fakeMachine({ address = ADDRESS, serial = SERIAL, name = 'Kitchen' } = {}) {
  const machine = {
    up: true,
    serial,
    name,
    profiles: [...PROFILES],
    lastShot: shotEntry(),
    total: 128,
    actions: [],
    loads: [],
    refuse: null,
  };
  const calls = [];
  const json = (status, body) =>
    new Response(body === undefined ? '' : JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  const fetch = async (url) => {
    const parsed = new URL(url);
    calls.push(`${parsed.host}${parsed.pathname}`);
    const port = Number(parsed.port || 80);
    if (!machine.up || parsed.hostname !== address.host || port !== address.port) {
      throw new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } });
    }
    const path = parsed.pathname.replace('/api/v1', '');
    if (path === '/machine') {
      return json(200, {
        name: machine.name,
        hostname: `meticulous${machine.serial}`,
        firmware: '1.2.3',
        serial: machine.serial,
        color: 'black',
      });
    }
    if (path === '/profile/list') return json(200, machine.profiles);
    if (path.startsWith('/profile/load/')) {
      const id = path.split('/').at(-1);
      if (machine.refuse === 'load')
        return json(409, { status: 'error', error: 'machine is busy' });
      const profile = machine.profiles.find((p) => p.id === id);
      if (!profile) return json(404, { status: 'error', error: 'profile not found' });
      machine.loads.push(id);
      return json(200, { id, name: profile.name });
    }
    if (path.startsWith('/action/')) {
      const action = path.split('/').at(-1);
      if (machine.refuse === action) return json(409, { status: 'error', action });
      machine.actions.push(action);
      return json(200, { action, status: 'ok' });
    }
    if (path === '/history/last') return json(200, machine.lastShot);
    if (path === '/history/stats') {
      return json(200, {
        totalSavedShots: machine.total,
        byProfile: [{ name: 'Italian', count: 100, profileVersions: 1 }],
      });
    }
    return json(404, { status: 'error' });
  };
  fetch.calls = calls;
  fetch.machine = machine;
  return fetch;
}

/**
 * @description A fake socket connector: `sockets` lists what was opened, each
 * with `emit(event, payload)` to play the machine and `closed`.
 * @returns {{open: Function, sockets: object[]}} The connector.
 */
function fakeLive() {
  const sockets = [];
  return {
    sockets,
    open(address, handlers) {
      const socket = {
        address,
        handlers,
        closed: false,
        emit(event, payload) {
          handlers[event]?.(payload);
        },
        close() {
          socket.closed = true;
        },
      };
      sockets.push(socket);
      return socket;
    },
  };
}

/**
 * @description A `status` frame of the firmware.
 * @param {object} [fields] - What differs from an idle machine.
 * @returns {object} The payload.
 */
function frame({
  state = 'idle',
  name = 'idle',
  extracting = false,
  p = 0,
  f = 0,
  w = 0.2,
  t = 89.6,
  profileTime = 0,
  profile = 'Italian',
} = {}) {
  return {
    name,
    sensors: { p, f, w, t, g: 0 },
    setpoints: { active: null },
    time: 0,
    profile: 'Italian',
    profile_time: profileTime,
    state,
    extracting,
    loaded_profile: profile,
    id: PROFILES[0].id,
  };
}

export { ADDRESS, SERIAL, PROFILES, shotEntry, fakeMachine, fakeLive, frame };
