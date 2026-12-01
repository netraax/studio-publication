const http = require('http');
const fs = require('fs/promises');
const fsSync = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const root = path.resolve(__dirname, '..');
const toolsDir = path.join(root, '.tools');
const cloudflared = path.join(toolsDir, process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');
const port = Number(process.env.MEDIA_SHARE_PORT || 3210);

const types = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.m4v': 'video/x-m4v',
  '.avi': 'video/x-msvideo',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

const usage = () => {
  console.log(`Usage: node scripts/share-media.js <fichier-video>

Copie le fichier choisi dans .media-share/<id-aléatoire>/ puis expose uniquement ce fichier
via une URL Cloudflare Quick Tunnel gratuite et temporaire. Aucun dossier Windows n'est exposé.
Laissez ce terminal ouvert jusqu'à ce que Buffer/Zernio ait récupéré la vidéo.`);
};

const downloadCloudflared = async () => {
  if (fsSync.existsSync(cloudflared)) return;
  await fs.mkdir(toolsDir, { recursive: true });
  const url = process.platform === 'win32'
    ? 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe'
    : 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64';
  console.log('Downloading cloudflared (one time, local .tools directory)...');
  const response = await fetch(url);
  if (!response.ok) throw new Error(`cloudflared download failed: HTTP ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length < 5_000_000) throw new Error('cloudflared download looks invalid');
  await fs.writeFile(cloudflared, data, { mode: 0o755 });
};

const main = async () => {
  const input = process.argv[2];
  if (!input || input === '--help' || input === '-h') {
    usage();
    return;
  }
  const source = path.resolve(input);
  const stat = await fs.stat(source).catch(() => null);
  if (!stat?.isFile()) throw new Error(`File not found: ${source}`);
  const ext = path.extname(source).toLowerCase();
  if (!types[ext]) throw new Error(`Unsupported media extension: ${ext}`);

  const token = crypto.randomBytes(24).toString('base64url');
  const shareDir = path.join(root, '.media-share', token);
  await fs.mkdir(shareDir, { recursive: true });
  const safeName = `media${ext}`;
  const sharedFile = path.join(shareDir, safeName);
  await fs.copyFile(source, sharedFile);
  await downloadCloudflared();

  const route = `/${token}/${safeName}`;
  const server = http.createServer((req, res) => {
    if (req.url !== route) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('not found');
      return;
    }
    res.writeHead(200, {
      'content-type': types[ext],
      'content-length': stat.size,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'content-disposition': `inline; filename="${safeName}"`,
    });
    fsSync.createReadStream(sharedFile).pipe(res);
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });

  const tunnel = spawn(cloudflared, ['tunnel', '--url', `http://127.0.0.1:${port}`, '--no-autoupdate'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let publicBase = '';
  let printed = false;
  const onData = (chunk) => {
    const text = chunk.toString();
    process.stderr.write(text);
    const match = text.match(/https:\/\/[-a-z0-9]+\.trycloudflare\.com/i);
    if (match && !printed) {
      publicBase = match[0];
      printed = true;
      console.log('\nPUBLIC MEDIA URL:');
      console.log(`${publicBase}${route}`);
      console.log('\nKeep this window open until the publisher has fetched the media. Ctrl+C stops sharing and deletes the temporary copy.');
    }
  };
  tunnel.stdout.on('data', onData);
  tunnel.stderr.on('data', onData);
  tunnel.on('exit', (code) => {
    if (!printed) {
      console.error(`cloudflared exited before creating a tunnel (${code})`);
      shutdown(1);
    }
  });

  let closing = false;
  const shutdown = async (code = 0) => {
    if (closing) return;
    closing = true;
    try { tunnel.kill(); } catch (err) {}
    server.close();
    await fs.rm(shareDir, { recursive: true, force: true }).catch(() => {});
    process.exit(code);
  };
  process.on('SIGINT', () => shutdown(0));
  process.on('SIGTERM', () => shutdown(0));
};

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
