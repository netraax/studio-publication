const fs = require('fs/promises');
const path = require('path');

const VIDEO_EXTENSIONS = new Set(['.mp4', '.mov', '.webm', '.m4v', '.avi']);
const root = path.resolve(__dirname, '..');

const readEnvFile = async (file) => {
  try {
    const content = await fs.readFile(file, 'utf8');
    const values = {};
    for (const line of content.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!match) continue;
      values[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
    return values;
  } catch (err) {
    return {};
  }
};

const usage = () => {
  console.log(`Usage: node scripts/import-local-media.js [dossier] [--recursive] [--adjust]

Le dossier peut aussi être défini par LOCAL_VIDEO_DIR.
La clé doit être dans POSTIZ_API_KEY, POSTIZ_API_KEY_FILE, .env.local (non commité) ou la configuration MCP locale.
Seules les vidéos sont importées. Postiz accepte surtout MP4 en stockage local; les autres formats sont signalés si l'API les refuse.`);
};

const walk = async (dir, recursive, output = []) => {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory() && recursive) {
      await walk(full, recursive, output);
    } else if (entry.isFile() && VIDEO_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      output.push(full);
    }
  }
  return output;
};

const main = async () => {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    usage();
    return;
  }
  const recursive = args.includes('--recursive');
  const adjust = args.includes('--adjust');
  const positional = args.filter((arg) => !arg.startsWith('--'));
  const localEnv = await readEnvFile(path.join(root, '.env.local'));
  const folder = path.resolve(positional[0] || process.env.LOCAL_VIDEO_DIR || localEnv.LOCAL_VIDEO_DIR || '');
  if (!positional[0] && !process.env.LOCAL_VIDEO_DIR && !localEnv.LOCAL_VIDEO_DIR) {
    usage();
    process.exitCode = 1;
    return;
  }

  let apiKey = process.env.POSTIZ_API_KEY || localEnv.POSTIZ_API_KEY || '';
  const keyFile = process.env.POSTIZ_API_KEY_FILE || localEnv.POSTIZ_API_KEY_FILE;
  if (!apiKey && keyFile) {
    apiKey = (await fs.readFile(path.resolve(keyFile), 'utf8')).trim();
  }
  if (!apiKey) {
    try {
      const mcpConfig = JSON.parse(await fs.readFile(path.join(root, '.devin', 'mcp_config.local.json'), 'utf8'));
      const header = mcpConfig?.mcpServers?.['postiz-social-studio']?.headers?.Authorization || '';
      apiKey = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
    } catch (err) {}
  }
  if (!apiKey) {
    throw new Error('POSTIZ_API_KEY is required (or POSTIZ_API_KEY_FILE / .env.local).');
  }

  const apiUrl = (process.env.POSTIZ_API_URL || localEnv.POSTIZ_API_URL || 'http://localhost:3100/public/v1').replace(/\/$/, '');
  const stat = await fs.stat(folder).catch(() => null);
  if (!stat?.isDirectory()) {
    throw new Error(`Folder not found: ${folder}`);
  }

  const files = await walk(folder, recursive);
  if (!files.length) {
    console.log(`No video files found in ${folder}`);
    return;
  }

  let imported = 0;
  let failed = 0;
  for (const file of files) {
    const buffer = await fs.readFile(file);
    const form = new FormData();
    form.append('file', new Blob([buffer]), path.basename(file));
    form.append('adjust', adjust ? 'true' : 'false');

    try {
      const response = await fetch(`${apiUrl}/upload`, {
        method: 'POST',
        headers: { Authorization: apiKey },
        body: form,
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        failed += 1;
        console.error(`FAIL ${path.basename(file)}: ${body.msg || body.message || response.status}`);
        continue;
      }
      imported += 1;
      console.log(`OK ${path.basename(file)} -> media ${body.id || '(id missing)'} (${body.status || 'ready'})`);
    } catch (err) {
      failed += 1;
      console.error(`FAIL ${path.basename(file)}: ${err.message}`);
    }
  }

  console.log(`Import finished: ${imported} imported, ${failed} failed, ${files.length} found.`);
  if (failed) process.exitCode = 1;
};

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
