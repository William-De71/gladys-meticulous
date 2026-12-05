// The real Socket.IO client of src/live.js against a real Socket.IO server on
// 127.0.0.1 (the backend of the machine speaks the same protocol, v5 / EIO4):
// connection over WebSocket, the events of the machine, the notification as
// JSON text, reconnection, close.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { createLive, parseNotification } from '../src/live.js';
import { frame } from './helpers/machine.js';

/**
 * @description A Socket.IO server on a free port of 127.0.0.1.
 * @returns {Promise<{io: Server, port: number, close: Function}>} The server.
 */
async function server() {
  const http = createServer();
  const io = new Server(http);
  await new Promise((resolve) => http.listen(0, '127.0.0.1', resolve));
  return {
    io,
    port: http.address().port,
    close: () => new Promise((resolve) => io.close(() => resolve())),
  };
}

const waitFor = (check, ms = 3000) =>
  new Promise((resolve, reject) => {
    const started = Date.now();
    const loop = () => {
      if (check()) return resolve();
      if (Date.now() - started > ms) return reject(new Error('timeout'));
      setTimeout(loop, 10);
    };
    loop();
  });

test('connects over WebSocket and relays the events of the machine', async () => {
  const machine = await server();
  const seen = [];
  machine.io.on('connection', (socket) => {
    socket.emit('status', frame({ state: 'brewing', name: 'heating' }));
    socket.emit('heater_status', 300);
    // The backend sends the notification as the JSON text of the message.
    socket.emit('notification', JSON.stringify({ id: 'n1', message: 'Descale soon', image: null }));
    socket.emit('profile', { change: 'update', profile_id: 'x' });
    socket.emit('sensors', { p: 1 });
  });
  const handle = createLive().open(
    { host: '127.0.0.1', port: machine.port },
    {
      connect: () => seen.push(['connect']),
      status: (payload) => seen.push(['status', payload.name]),
      heater_status: (seconds) => seen.push(['heater', seconds]),
      notification: (message) => seen.push(['notification', message]),
      profile: (payload) => seen.push(['profile', payload.change]),
    },
  );
  try {
    await waitFor(() => seen.length >= 5);
    assert.deepEqual(seen, [
      ['connect'],
      ['status', 'heating'],
      ['heater', 300],
      ['notification', { id: 'n1', message: 'Descale soon' }],
      ['profile', 'update'],
    ]);
  } finally {
    handle.close();
    await machine.close();
  }
});

test('a server going away is a disconnect; the client comes back by itself', async () => {
  const machine = await server();
  const seen = [];
  const handle = createLive({ reconnectDelayMs: 50 }).open(
    { host: '127.0.0.1', port: machine.port },
    {
      connect: () => seen.push('connect'),
      disconnect: (reason) => seen.push(`disconnect:${reason}`),
    },
  );
  try {
    await waitFor(() => seen.includes('connect'));
    for (const socket of await machine.io.fetchSockets()) socket.disconnect(false);
    await waitFor(() => seen.some((s) => s.startsWith('disconnect')));
    // "io server disconnect": socket.io does not reconnect by itself then,
    // live.js does.
    assert.match(seen[1], /disconnect:io server disconnect/);
    await waitFor(() => seen.filter((s) => s === 'connect').length === 2);
  } finally {
    handle.close();
    await machine.close();
  }
});

test('notifications: JSON text or object, empty or broken ones dropped', () => {
  assert.deepEqual(parseNotification('{"id":1,"message":" Hi "}'), { id: '1', message: 'Hi' });
  assert.deepEqual(parseNotification({ message: 'Hello' }), { id: '', message: 'Hello' });
  assert.equal(parseNotification('{oops'), null);
  assert.equal(parseNotification({ message: '  ' }), null);
  assert.equal(parseNotification(null), null);
});
