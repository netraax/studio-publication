require('dotenv').config();
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { PrismaClient } = require('@prisma/client');
const EVP_BytesToKey = require('evp_bytestokey');

const decrypt = (hexCiphertext) => {
  const algorithm = 'aes-256-cbc';
  const { keyLength, ivLength } = crypto.getCipherInfo(algorithm);
  const { key, iv } = EVP_BytesToKey(Buffer.from(process.env.JWT_SECRET || '', 'utf8'), null, keyLength * 8, ivLength, 'md5');
  const decipher = crypto.createDecipheriv(algorithm, key, iv);
  return Buffer.concat([decipher.update(hexCiphertext, 'hex'), decipher.final()]).toString('utf8');
};

const main = async () => {
  const prisma = new PrismaClient();
  try {
    const org = await prisma.organization.findFirst({ select: { apiKey: true } });
    if (!org?.apiKey) throw new Error('No organization API key found in the local database');
    const apiKey = org.apiKey;
    const file = path.join(process.cwd(), '.devin', 'mcp_config.local.json');
    const config = {
      mcpServers: {
        'postiz-social-studio': {
          url: 'http://localhost:3100/mcp',
          transport: 'http',
          headers: {
            Authorization: `Bearer ${apiKey}`,
          },
        },
      },
    };
    await fs.writeFile(file, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
    console.log('Local MCP config written to .devin/mcp_config.local.json (gitignored; secret value not displayed).');
  } finally {
    await prisma.$disconnect();
  }
};

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
