const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const envValue = (key) => {
  if (process.env[key]) return process.env[key];
  try {
    const match = fs
      .readFileSync(path.join(root, '.env'), 'utf8')
      .match(new RegExp(`^${key}=(.*)$`, 'm'));
    return match?.[1].trim().replace(/^["']|["']$/g, '');
  } catch {
    return undefined;
  }
};
const uploadRoot = path.resolve(
  envValue('UPLOAD_DIRECTORY') || path.join(root, 'uploads')
);
const port = Number(envValue('PUBLIC_MEDIA_PORT') || 3210);

const types = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.m4v': 'video/x-m4v',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};

const end = (res, status, headers = {}, body = '') => {
  res.writeHead(status, headers);
  res.end(body);
};

const notFound = (req, res) =>
  end(
    res,
    404,
    {
      'content-type': 'text/plain; charset=utf-8',
      'x-content-type-options': 'nosniff',
    },
    req.method === 'HEAD' ? '' : 'not found'
  );

const controlToken = process.env.STUDIO_ECO_CONTROL_TOKEN;

const closeControlledServer = (server, res) => {
  end(
    res,
    202,
    { 'content-type': 'application/json; charset=utf-8' },
    JSON.stringify({ status: 'closing' })
  );
  setImmediate(() => {
    server.close(() => process.exit(0));
    if (typeof server.closeIdleConnections === 'function') {
      server.closeIdleConnections();
    }
  });
};

const server = http.createServer((req, res) => {
  if (!req.url) return notFound(req, res);

  let url;
  try {
    url = new URL(req.url, 'http://127.0.0.1');
  } catch {
    return end(
      res,
      400,
      { 'content-type': 'text/plain; charset=utf-8' },
      'bad request'
    );
  }

  if (url.pathname === '/eco-control/shutdown') {
    const remote = req.socket.remoteAddress || '';
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote);
    if (
      req.method !== 'POST' ||
      !local ||
      !controlToken ||
      req.headers['x-studio-eco-token'] !== controlToken
    ) {
      return end(
        res,
        403,
        { 'content-type': 'application/json; charset=utf-8' },
        JSON.stringify({ status: 'forbidden' })
      );
    }
    return closeControlledServer(server, res);
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return end(
      res,
      405,
      {
        allow: 'GET, HEAD',
        'content-type': 'text/plain; charset=utf-8',
      },
      'method not allowed'
    );
  }

  if (url.pathname === '/healthz') {
    return end(
      res,
      200,
      { 'content-type': 'application/json; charset=utf-8' },
      JSON.stringify({ ok: true })
    );
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return end(
      res,
      400,
      { 'content-type': 'text/plain; charset=utf-8' },
      'bad request'
    );
  }

  if (
    !pathname.startsWith('/uploads/') ||
    pathname.includes('\0') ||
    pathname.endsWith('/')
  ) {
    return notFound(req, res);
  }

  const relativePath = pathname.slice('/uploads/'.length);
  const filePath = path.resolve(uploadRoot, relativePath);
  const rootWithSep = uploadRoot.endsWith(path.sep)
    ? uploadRoot
    : uploadRoot + path.sep;
  if (!filePath.startsWith(rootWithSep)) {
    return end(
      res,
      403,
      { 'content-type': 'text/plain; charset=utf-8' },
      'forbidden'
    );
  }

  const contentType = types[path.extname(filePath).toLowerCase()];
  if (!contentType) return notFound(req, res);

  fs.stat(filePath, (statErr, stat) => {
    if (statErr || !stat.isFile()) return notFound(req, res);

    let start = 0;
    let finish = Math.max(stat.size - 1, 0);
    let status = 200;
    const headers = {
      'content-type': contentType,
      'accept-ranges': 'bytes',
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      'access-control-allow-origin': '*',
    };

    const range = req.headers.range;
    if (range && stat.size > 0) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
      if (!match || (!match[1] && !match[2])) {
        return end(res, 416, { 'content-range': `bytes */${stat.size}` });
      }

      if (!match[1]) {
        const suffixLength = Number(match[2]);
        if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
          return end(res, 416, { 'content-range': `bytes */${stat.size}` });
        }
        start = Math.max(stat.size - suffixLength, 0);
      } else {
        start = Number(match[1]);
        finish = match[2]
          ? Math.min(Number(match[2]), stat.size - 1)
          : stat.size - 1;
      }

      if (
        !Number.isSafeInteger(start) ||
        !Number.isSafeInteger(finish) ||
        start >= stat.size ||
        start > finish
      ) {
        return end(res, 416, { 'content-range': `bytes */${stat.size}` });
      }
      status = 206;
      headers['content-range'] = `bytes ${start}-${finish}/${stat.size}`;
    }

    const length = stat.size === 0 ? 0 : finish - start + 1;
    headers['content-length'] = String(length);
    res.writeHead(status, headers);
    if (req.method === 'HEAD' || length === 0) {
      res.end();
      return;
    }

    const stream = fs.createReadStream(filePath, { start, end: finish });
    stream.on('error', () => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
    stream.pipe(res);
  });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Public uploads media server listening on 127.0.0.1:${port}`);
  console.log(`Serving files from ${uploadRoot}`);
});
