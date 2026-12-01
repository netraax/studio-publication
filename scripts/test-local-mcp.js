const fs = require('fs/promises');
const path = require('path');

const readKey = async () => {
  const file = path.join(process.cwd(), '.devin', 'mcp_config.local.json');
  const config = JSON.parse(await fs.readFile(file, 'utf8'));
  const header = config?.mcpServers?.['postiz-social-studio']?.headers?.Authorization || '';
  if (!header.startsWith('Bearer ')) throw new Error('Run node scripts/configure-local-mcp.js first');
  return header.slice('Bearer '.length);
};

const rpc = async (key, body, sessionId) => {
  const headers = {
    Authorization: `Bearer ${key}`,
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
  };
  if (sessionId) headers['mcp-session-id'] = sessionId;
  const response = await fetch('http://localhost:3100/mcp', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const text = await response.text();
  return { response, text, sessionId: response.headers.get('mcp-session-id') || sessionId };
};

const payloadFromSse = (text) => {
  const line = text.split(/\r?\n/).find((item) => item.startsWith('data:'));
  if (!line) return null;
  try { return JSON.parse(line.slice(5).trim()); } catch (err) { return null; }
};

const main = async () => {
  const key = await readKey();
  const init = await rpc(key, {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'vintalyze-local-check', version: '1.0.0' },
    },
  });
  if (!init.response.ok) throw new Error(`MCP initialize failed: HTTP ${init.response.status}`);
  let session = init.sessionId;
  await rpc(key, { jsonrpc: '2.0', method: 'notifications/initialized' }, session).catch(() => null);
  const tools = await rpc(key, { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }, session);
  if (!tools.response.ok) throw new Error(`MCP tools/list failed: HTTP ${tools.response.status}`);
  const data = payloadFromSse(tools.text) || JSON.parse(tools.text || '{}');
  const names = (data?.result?.tools || []).map((tool) => tool.name).filter(Boolean);
  console.log(`MCP initialize: OK`);
  console.log(`MCP tools/list: OK (${names.length} tools)`);
  console.log(names.slice(0, 30).join(', '));
};

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
