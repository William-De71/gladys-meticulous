// -----------------------------------------------------------------------------
// The live side of a Meticulous machine: the Socket.IO server of its backend
// (same port as the REST API, path /socket.io). It pushes, without polling:
//   - `status`         the last frame of the firmware, several times a
//                      second: state (idle, brewing, purge, home), the stage
//                      name ("heating", "click to start", a profile stage…),
//                      extracting, pressure / flow / weight / temperature,
//                      the loaded profile;
//   - `heater_status`  the seconds left before the heater turns itself off
//                      after a preheat (0: off);
//   - `notification`   a message of the machine, as the JSON text of
//                      `{ id, message, image, responses, timestamp }`;
//   - `profile`        a profile was created, changed, deleted or loaded;
//   - `settings`       the settings were saved.
// The payloads are those of bindings/socketio.d.ts in meticulous-backend.
//
// The integration only listens: it never emits on the socket (the commands
// go through the REST API), and never acknowledges a notification (the
// machine's screen and app do).
// -----------------------------------------------------------------------------

import { io } from 'socket.io-client';
import { baseUrl } from './meticulous-api.js';

const EVENTS = ['status', 'heater_status', 'notification', 'profile', 'settings'];

/**
 * @description A notification payload: the JSON text of a message.
 * @param {unknown} payload - What the socket sent.
 * @returns {{id: string, message: string}|null} The message, null when unreadable.
 */
function parseNotification(payload) {
  let value = payload;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== 'object' || typeof value.message !== 'string') return null;
  const message = value.message.trim();
  if (!message) return null;
  return { id: String(value.id ?? ''), message };
}

/**
 * @description Create the connector of the live sockets.
 * @param {object} [options] - Options.
 * @param {Function} [options.connect] - `(url, options) => socket` (tests: a fake).
 * @param {number} [options.reconnectDelayMs] - Wait after a server-side close.
 * @returns {{open: Function}} The connector.
 */
function createLive({ connect = io, reconnectDelayMs = 5000 } = {}) {
  return {
    /**
     * @description Open the socket of a machine; it reconnects by itself.
     * @param {{host: string, port: number}} address - The machine.
     * @param {object} handlers - `{ connect, disconnect, status, heater_status,
     *   notification, profile, settings }`, each optional.
     * @returns {{close: Function}} The handle.
     */
    open(address, handlers) {
      const socket = connect(baseUrl(address), {
        transports: ['websocket'],
        reconnection: true,
        reconnectionDelay: 2000,
        reconnectionDelayMax: 30000,
        timeout: 10000,
      });
      socket.on('connect', () => handlers.connect?.());
      let closed = false;
      let retry = null;
      socket.on('disconnect', (reason) => {
        handlers.disconnect?.(String(reason ?? ''));
        // socket.io reconnects by itself after a lost transport, but not when
        // the server closed the socket on purpose (a backend shutting down
        // cleanly): try again a little later.
        if (reason === 'io server disconnect' && !closed) {
          retry = setTimeout(() => socket.connect(), reconnectDelayMs);
          retry.unref?.();
        }
      });
      socket.on('connect_error', (err) => handlers.disconnect?.(String(err?.message ?? 'error')));
      for (const event of EVENTS) {
        socket.on(event, (payload) => {
          if (event === 'notification') {
            const parsed = parseNotification(payload);
            if (parsed) handlers.notification?.(parsed);
          } else {
            handlers[event]?.(payload);
          }
        });
      }
      return {
        close() {
          closed = true;
          clearTimeout(retry);
          socket.removeAllListeners?.();
          socket.close();
        },
      };
    },
  };
}

export { EVENTS, createLive, parseNotification };
