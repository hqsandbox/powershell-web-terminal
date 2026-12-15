import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import * as pty from 'node-pty';
import { WebSocket, WebSocketServer } from 'ws';

const config = JSON.parse(readFileSync(new URL('./config.local.json', import.meta.url), 'utf8'));
const shortcutsFile = new URL('./shortcuts.local.json', import.meta.url);
let shortcuts = [];
try {
  const entries = JSON.parse(readFileSync(shortcutsFile, 'utf8'));
  shortcuts = entries.filter((entry) =>
    (entry.type === 'command' || entry.type === 'text') && typeof entry.value === 'string');
} catch (error) {
  if (error.code !== 'ENOENT') throw new Error('Invalid shortcuts.local.json.');
}

const { login, origin, port, shell, directory, noProfile } = config;
if (!login || !origin || !shell || !directory || !Number.isInteger(port)) {
  throw new Error('Invalid local configuration. Run setup.ps1.');
}
const require = createRequire(import.meta.url);
const assets = new Map([
  ['/', [new URL('./public/index.html', import.meta.url), 'text/html; charset=utf-8']],
  ['/app.js', [new URL('./public/app.js', import.meta.url), 'text/javascript; charset=utf-8']],
  ['/style.css', [new URL('./public/style.css', import.meta.url), 'text/css; charset=utf-8']],
  ['/xterm.js', [require.resolve('@xterm/xterm'), 'text/javascript; charset=utf-8']],
  ['/xterm.css', [require.resolve('@xterm/xterm/css/xterm.css'), 'text/css; charset=utf-8']],
  ['/addon-fit.js', [require.resolve('@xterm/addon-fit'), 'text/javascript; charset=utf-8']],
].map(([path, [file, type]]) => [path, { type, body: readFileSync(file) }]));
assets.set('/shortcuts.json', {
  type: 'application/json; charset=utf-8',
  body: JSON.stringify(shortcuts.map(({ type, label, value }, id) => ({
    id, type, label: label || undefined, command: type === 'command' ? value : undefined,
  }))),
});

const historyLimit = 128 * 1024;
const outputLimit = 256 * 1024;
let session;
let history = '';
let owner;

const authorized = (request) => request.socket.remoteAddress === '127.0.0.1'
  && request.headers['tailscale-user-login'] === login;

const server = createServer((request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Content-Security-Policy',
    `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' ${origin.replace('https:', 'wss:')}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`);

  if (!authorized(request)) {
    response.writeHead(403).end('Open this page with your authorized Tailscale account.');
    return;
  }
  const asset = assets.get(request.url);
  if (!asset || request.method !== 'GET') {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'Content-Type': asset.type }).end(asset.body);
});

const sockets = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

server.on('upgrade', (request, socket, head) => {
  if (request.url !== '/terminal' || !authorized(request) || request.headers.origin !== origin) {
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    return;
  }
  sockets.handleUpgrade(request, socket, head, (client) => sockets.emit('connection', client));
});

function startSession(cols, rows) {
  const args = noProfile ? ['-NoProfile'] : [];
  const terminal = pty.spawn(shell, args, { cols, rows, cwd: directory });
  terminal.onData((data) => {
    history = (history + data).slice(-historyLimit);
    if (owner?.readyState !== WebSocket.OPEN) return;
    if (owner.bufferedAmount > outputLimit) {
      owner.terminate();
      return;
    }
    owner.send(data);
  });
  terminal.onExit(() => {
    session = undefined;
    history = '';
    owner?.close(4001, 'PowerShell exited');
  });
  return terminal;
}

sockets.on('connection', (client) => {
  owner?.close(4002, 'Opened elsewhere');
  owner = client;
  client.alive = true;
  client.on('pong', () => { client.alive = true; });
  client.on('error', () => client.terminate());
  client.on('close', () => {
    if (owner === client) owner = undefined;
  });
  client.on('message', (data, binary) => {
    if (binary || owner !== client) return;
    let message;
    try {
      message = JSON.parse(data.toString());
    } catch {
      client.close(1007, 'Invalid message');
      return;
    }
    if (message?.type === 'input' && typeof message.data === 'string') {
      session?.write(message.data);
      return;
    }
    if (message?.type === 'text' && Number.isInteger(message.id)) {
      const shortcut = shortcuts[message.id];
      if (shortcut?.type === 'text') session?.write(shortcut.value);
      return;
    }
    if (message?.type !== 'size' || !Number.isInteger(message.cols) || !Number.isInteger(message.rows)
      || message.cols < 2 || message.cols > 500 || message.rows < 2 || message.rows > 300) return;

    try {
      if (!session) {
        session = startSession(message.cols, message.rows);
      } else {
        session.resize(message.cols, message.rows);
      }
    } catch (error) {
      console.error('PowerShell terminal:', error.message);
      client.close(4003, 'PowerShell could not start or resize');
    }
  });
  if (history) client.send(history);
});

setInterval(() => {
  for (const client of sockets.clients) {
    if (client.readyState !== WebSocket.OPEN) continue;
    if (!client.alive) {
      client.terminate();
      continue;
    }
    client.alive = false;
    client.ping();
  }
}, 30_000).unref();

server.listen(port, '127.0.0.1', () => console.log(`Listening on 127.0.0.1:${port}`));
