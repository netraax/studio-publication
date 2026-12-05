const http = require('http');
const path = require('path');

const token = process.env.STUDIO_ECO_CONTROL_TOKEN;
const controlledServers = new WeakSet();

const isLocalAddress = (value) =>
  ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(value || '');

const activeServers = new Set();
let closing = false;

const closeServers = () => {
  if (closing) return;
  closing = true;
  if (!activeServers.size) process.exit(0);
  let remaining = activeServers.size;
  for (const server of activeServers) {
    server.close(() => {
      remaining -= 1;
      if (!remaining) process.exit(0);
    });
    if (typeof server.closeIdleConnections === 'function') {
      server.closeIdleConnections();
    }
  }
};

const controlledResponse = (req, res) => {
  if (!req.url || req.url.split('?')[0] !== '/eco-control/shutdown') return false;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  if (
    req.method !== 'POST' ||
    !isLocalAddress(req.socket.remoteAddress) ||
    !token ||
    req.headers['x-studio-eco-token'] !== token
  ) {
    if (!res.headersSent) {
      res.statusCode = 403;
      res.end(JSON.stringify({ status: 'forbidden' }));
    }
    return true;
  }
  if (!res.headersSent) {
    res.statusCode = 202;
    res.end(JSON.stringify({ status: 'closing' }));
  }
  setImmediate(closeServers);
  return true;
};

const wrapListener = (listener) =>
  function controlledRequestListener(req, res) {
    if (controlledResponse(req, res)) return;
    return listener.apply(this, arguments);
  };

const originalCreateServer = http.createServer;
http.createServer = function createControlledServer(...args) {
  const index = args.findIndex((value) => typeof value === 'function');
  if (index >= 0) args[index] = wrapListener(args[index]);
  const server = originalCreateServer.apply(this, args);
  if (!controlledServers.has(server)) {
    controlledServers.add(server);
    activeServers.add(server);
    server.on('close', () => activeServers.delete(server));
    if (index < 0) {
      server.on('request', (req, res) => {
        controlledResponse(req, res);
      });
    }
  }
  return server;
};

const nextBin = path.join(
  __dirname,
  '..',
  'node_modules',
  'next',
  'dist',
  'bin',
  'next'
);
process.argv = [process.execPath, nextBin, ...process.argv.slice(2)];
require(nextBin);
