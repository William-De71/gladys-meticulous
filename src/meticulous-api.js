// -----------------------------------------------------------------------------
// The HTTP side of a Meticulous espresso machine: its REST API under
// /api/v1, on port 80 of the machine (nginx in front of the backend, which
// listens on 127.0.0.1:8080). No authentication on the local network.
//
// Only the routes the integration needs, as the backend of the machine
// (MeticulousHome/meticulous-backend) serves them:
//   GET /api/v1/machine               identity: name, hostname, serial, firmware
//   GET /api/v1/profile/list          the saved profiles (without their stages)
//   GET /api/v1/profile/load/<id>     load a profile (refused while busy)
//   GET /api/v1/action/<action>       start, stop, tare, preheat, purge… (409: refused)
//   GET /api/v1/history/last          the last shot, with its curve (null: none)
//   GET /api/v1/history/stats         the number of shots, per profile
//
// Every request has a timeout; an answer that is not JSON is an error.
// -----------------------------------------------------------------------------

const DEFAULT_PORT = 80;
const TIMEOUT_MS = 8000;
// The actions the firmware takes (Machine.ALLOWED_ESP_ACTIONS of the backend).
const MACHINE_ACTIONS = ['start', 'stop', 'tare', 'preheat', 'purge', 'continue', 'home'];

const ERRORS = {
  UNREACHABLE: 'unreachable',
  TIMEOUT: 'timeout',
  REFUSED: 'refused',
  HTTP: 'http',
  INVALID: 'invalid',
};

class MeticulousError extends Error {
  /**
   * @param {string} kind - One of ERRORS.
   * @param {string} message - What happened.
   * @param {number} [status] - The HTTP status.
   */
  constructor(kind, message, status) {
    super(message);
    this.name = 'MeticulousError';
    this.kind = kind;
    this.status = status ?? null;
  }
}

/**
 * @description The machines typed in the configuration: "meticulous.local,
 * 192.168.1.40, [fd00::40]:8080". Port 80 when absent; duplicates removed.
 * @param {unknown} text - The configuration value.
 * @returns {Array<{host: string, port: number}>} The addresses.
 * @example
 * parseAddresses('meticulous.local, 192.168.1.40:8080');
 * // -> [{ host: 'meticulous.local', port: 80 }, { host: '192.168.1.40', port: 8080 }]
 */
function parseAddresses(text) {
  const found = new Map();
  for (const raw of String(text ?? '').split(/[,;\s]+/)) {
    let entry = raw.trim().replace(/^https?:\/\//i, '');
    entry = entry.replace(/\/.*$/, '');
    if (!entry) continue;
    let host = entry;
    let port = DEFAULT_PORT;
    const bracketed = entry.match(/^\[([^\]]+)\](?::(\d+))?$/);
    if (bracketed) {
      host = bracketed[1];
      if (bracketed[2]) port = Number(bracketed[2]);
    } else if ((entry.match(/:/g) ?? []).length === 1) {
      const [name, number] = entry.split(':');
      host = name;
      port = Number(number);
    }
    if (!host || !Number.isInteger(port) || port < 1 || port > 65535) continue;
    if (!/^[a-z0-9.:_-]+$/i.test(host)) continue;
    found.set(`${host.toLowerCase()}:${port}`, { host: host.toLowerCase(), port });
  }
  return [...found.values()];
}

/**
 * @description The root URL of a machine.
 * @param {{host: string, port: number}} address - The machine.
 * @returns {string} "http://host:port".
 */
function baseUrl({ host, port }) {
  const name = host.includes(':') ? `[${host}]` : host;
  return `http://${name}:${port ?? DEFAULT_PORT}`;
}

/**
 * @description Create the HTTP client.
 * @param {object} [options] - Options.
 * @param {typeof fetch} [options.fetch] - fetch (tests).
 * @param {number} [options.timeoutMs] - Timeout of a request.
 * @param {string} [options.userAgent] - The User-Agent sent.
 * @returns {object} The client.
 */
function createMeticulousApi({
  fetch: fetchImpl = globalThis.fetch,
  timeoutMs = TIMEOUT_MS,
  userAgent = 'gladys-meticulous',
} = {}) {
  /**
   * @description One GET request, its JSON answer.
   * @param {{host: string, port: number}} address - The machine.
   * @param {string} path - The path under /api/v1.
   * @returns {Promise<unknown>} The answer (null for an empty one).
   */
  async function get(address, path) {
    const url = `${baseUrl(address)}/api/v1${path}`;
    let response;
    try {
      response = await fetchImpl(url, {
        headers: { Accept: 'application/json', 'User-Agent': userAgent },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new MeticulousError(ERRORS.TIMEOUT, `No answer from ${address.host} in time`);
      }
      throw new MeticulousError(
        ERRORS.UNREACHABLE,
        `${address.host} unreachable (${err?.cause?.code ?? err?.message ?? 'network'})`,
      );
    }
    const text = await response.text().catch(() => '');
    let body = null;
    if (text.trim()) {
      try {
        body = JSON.parse(text);
      } catch {
        if (response.ok) {
          throw new MeticulousError(ERRORS.INVALID, `Not a Meticulous answer from ${address.host}`);
        }
      }
    }
    if (response.status === 409 || response.status === 403) {
      const reason = body?.error ?? body?.status ?? 'refused';
      throw new MeticulousError(ERRORS.REFUSED, `The machine refused: ${reason}`, response.status);
    }
    if (!response.ok) {
      const reason = body?.error ?? response.statusText ?? '';
      throw new MeticulousError(
        ERRORS.HTTP,
        `HTTP ${response.status}${reason ? `: ${reason}` : ''}`,
        response.status,
      );
    }
    return body;
  }

  return {
    /**
     * @description Who the machine is.
     * @param {{host: string, port: number}} address - The machine.
     * @returns {Promise<object>} `{ name, hostname, serial, firmware, ... }`.
     */
    async machine(address) {
      const info = await get(address, '/machine');
      if (!info || typeof info !== 'object' || !('hostname' in info || 'serial' in info)) {
        throw new MeticulousError(ERRORS.INVALID, `Not a Meticulous machine at ${address.host}`);
      }
      return info;
    },
    /**
     * @param {{host: string, port: number}} address - The machine.
     * @returns {Promise<object[]>} The saved profiles.
     */
    async profiles(address) {
      const list = await get(address, '/profile/list');
      return Array.isArray(list) ? list.filter((p) => p && typeof p.id === 'string') : [];
    },
    /**
     * @param {{host: string, port: number}} address - The machine.
     * @param {string} id - The profile id.
     * @returns {Promise<object>} `{ id, name }` of the loaded profile.
     */
    async loadProfile(address, id) {
      if (!/^[0-9a-f-]+$/i.test(String(id))) {
        throw new MeticulousError(ERRORS.INVALID, `Invalid profile id: ${id}`);
      }
      return (await get(address, `/profile/load/${id}`)) ?? {};
    },
    /**
     * @param {{host: string, port: number}} address - The machine.
     * @param {string} action - One of MACHINE_ACTIONS.
     * @returns {Promise<void>} Done.
     */
    async action(address, action) {
      if (!MACHINE_ACTIONS.includes(action)) {
        throw new MeticulousError(ERRORS.INVALID, `Unknown action: ${action}`);
      }
      const answer = await get(address, `/action/${action}`);
      if (answer?.status === 'error') {
        throw new MeticulousError(ERRORS.REFUSED, `The machine refused: ${action}`);
      }
    },
    /**
     * @param {{host: string, port: number}} address - The machine.
     * @returns {Promise<object|null>} The last shot, null when there is none.
     */
    async lastShot(address) {
      const shot = await get(address, '/history/last');
      return shot && typeof shot === 'object' && !Array.isArray(shot) ? shot : null;
    },
    /**
     * @param {{host: string, port: number}} address - The machine.
     * @returns {Promise<{total: number, byProfile: object[]}>} The statistics.
     */
    async stats(address) {
      const stats = await get(address, '/history/stats');
      return {
        total: Number.isFinite(stats?.totalSavedShots) ? stats.totalSavedShots : null,
        byProfile: Array.isArray(stats?.byProfile) ? stats.byProfile : [],
      };
    },
  };
}

export {
  DEFAULT_PORT,
  MACHINE_ACTIONS,
  ERRORS,
  MeticulousError,
  parseAddresses,
  baseUrl,
  createMeticulousApi,
};
