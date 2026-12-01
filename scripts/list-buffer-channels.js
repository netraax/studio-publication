const fs = require('fs/promises');
const path = require('path');

const readEnvFile = async (file) => {
  try {
    const content = await fs.readFile(file, 'utf8');
    const values = {};
    for (const line of content.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (match) values[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
    return values;
  } catch (err) {
    return {};
  }
};

const gql = async (apiKey, query) => {
  const response = await fetch('https://api.buffer.com', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Buffer API HTTP ${response.status}`);
  if (body.errors?.length) throw new Error(body.errors[0].message || 'Buffer GraphQL error');
  return body.data;
};

const main = async () => {
  const localEnv = await readEnvFile(path.join(process.cwd(), '.env.local'));
  const apiKey = process.env.BUFFER_API_KEY || localEnv.BUFFER_API_KEY;
  if (!apiKey) {
    console.log('Put BUFFER_API_KEY in .env.local (gitignored), then rerun: node scripts/list-buffer-channels.js');
    process.exitCode = 1;
    return;
  }
  const orgData = await gql(apiKey, 'query GetOrganizations { account { organizations { id name } } }');
  const organizations = orgData?.account?.organizations || [];
  if (!organizations.length) throw new Error('No Buffer organization returned');
  console.log('Buffer organizations:');
  for (const org of organizations) console.log(`- ${org.name || '(unnamed)'}: ${org.id}`);

  for (const org of organizations) {
    const query = `query GetChannels { channels(input: { organizationId: ${JSON.stringify(org.id)} }) { id name displayName service } }`;
    const data = await gql(apiKey, query);
    const channels = data?.channels || [];
    console.log(`\nChannels for ${org.name || org.id}:`);
    for (const channel of channels) {
      const marker = channel.service === 'tiktok' ? '  <-- use this id for TikTok via Buffer' : '';
      console.log(`- [${channel.service}] ${channel.displayName || channel.name || '(unnamed)'}: ${channel.id}${marker}`);
    }
  }
  console.log('\nDo not paste the API key in chat. Enter it only in the local Social Studio connection form.');
};

main().catch((err) => {
  console.error(`Unable to list Buffer channels: ${err.message}`);
  process.exit(1);
});
