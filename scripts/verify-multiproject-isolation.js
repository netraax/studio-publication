require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const crypto = require('crypto');

const prisma = new PrismaClient();
const prefix = 'enc:v1:';
const key = Buffer.from(process.env.ENCRYPTION_KEY || '', 'base64');
const keyId = crypto.createHash('sha256').update(key).digest('hex').slice(0, 8);

const encrypt = (value) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([iv, cipher.update(value, 'utf8'), cipher.final(), cipher.getAuthTag()]);
  return `${prefix}${keyId}:${data.toString('base64')}`;
};

const decrypt = (value) => {
  const [id, encoded] = value.slice(prefix.length).split(':');
  if (id !== keyId) throw new Error('unexpected encryption key id');
  const buffer = Buffer.from(encoded, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, buffer.subarray(0, 12));
  decipher.setAuthTag(buffer.subarray(buffer.length - 16));
  return Buffer.concat([
    decipher.update(buffer.subarray(12, buffer.length - 16)),
    decipher.final(),
  ]).toString('utf8');
};

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

(async () => {
  const org = await prisma.organization.findFirst({ select: { id: true } });
  if (!org) throw new Error('No organization found');
  const suffix = crypto.randomBytes(4).toString('hex');
  const rollback = new Error('rollback-after-successful-test');
  let duplicateRejected = false;

  try {
    await prisma.$transaction(async (tx) => {
      const projectA = await tx.customer.create({ data: { orgId: org.id, name: `TEST_PROJECT_A_${suffix}`, color: '#10b981' } });
      const projectB = await tx.customer.create({ data: { orgId: org.id, name: `TEST_PROJECT_B_${suffix}`, color: '#8b5cf6' } });
      const tokenA = `buffer-token-a-${suffix}`;
      const tokenB = `buffer-token-b-${suffix}`;
      const base = {
        organizationId: org.id,
        type: 'social',
        providerIdentifier: 'buffer-tiktok',
        postingTimes: '[]',
        additionalSettings: '[]',
      };
      const integrationA = await tx.integration.create({
        data: {
          ...base,
          internalId: `buffer-channel-a-${suffix}`,
          rootInternalId: `buffer-channel-a-${suffix}`,
          name: 'Test TikTok A',
          token: encrypt(tokenA),
          customerId: projectA.id,
        },
      });
      const integrationB = await tx.integration.create({
        data: {
          ...base,
          internalId: `buffer-channel-b-${suffix}`,
          rootInternalId: `buffer-channel-b-${suffix}`,
          name: 'Test TikTok B',
          token: encrypt(tokenB),
          customerId: projectB.id,
        },
      });

      assert(integrationA.id !== integrationB.id, 'integrations must be independent rows');
      assert(integrationA.token !== integrationB.token, 'distinct tokens must not overwrite each other');
      assert(decrypt(integrationA.token) === tokenA, 'token A must decrypt independently');
      assert(decrypt(integrationB.token) === tokenB, 'token B must decrypt independently');
      assert(integrationA.customerId === projectA.id && integrationB.customerId === projectB.id, 'project association mismatch');

      const groupA = `group-a-${suffix}`;
      const groupB = `group-b-${suffix}`;
      await tx.post.create({
        data: {
          organizationId: org.id,
          integrationId: integrationA.id,
          publishDate: new Date(),
          content: '<p>test project a</p>',
          group: groupA,
          state: 'DRAFT',
        },
      });
      await tx.post.create({
        data: {
          organizationId: org.id,
          integrationId: integrationB.id,
          publishDate: new Date(),
          content: '<p>test project b</p>',
          group: groupB,
          state: 'DRAFT',
        },
      });

      const calendarA = await tx.post.count({ where: { group: { in: [groupA, groupB] }, integration: { customerId: projectA.id } } });
      const calendarB = await tx.post.count({ where: { group: { in: [groupA, groupB] }, integration: { customerId: projectB.id } } });
      assert(calendarA === 1 && calendarB === 1, 'calendar/post isolation by project failed');

      await tx.analyticsPostSnapshot.create({
        data: {
          organizationId: org.id,
          integrationId: integrationA.id,
          remotePostId: `remote-a-${suffix}`,
          network: 'tiktok',
          metricsStatus: 'ok',
          views: 10,
        },
      });
      await tx.analyticsPostSnapshot.create({
        data: {
          organizationId: org.id,
          integrationId: integrationB.id,
          remotePostId: `remote-b-${suffix}`,
          network: 'tiktok',
          metricsStatus: 'ok',
          views: 20,
        },
      });
      const statsA = await tx.analyticsPostSnapshot.findMany({ where: { remotePostId: { in: [`remote-a-${suffix}`, `remote-b-${suffix}`] }, integrationId: integrationA.id } });
      const statsB = await tx.analyticsPostSnapshot.findMany({ where: { remotePostId: { in: [`remote-a-${suffix}`, `remote-b-${suffix}`] }, integrationId: integrationB.id } });
      assert(statsA.length === 1 && statsA[0].views === 10, 'analytics isolation for project A failed');
      assert(statsB.length === 1 && statsB[0].views === 20, 'analytics isolation for project B failed');

      throw rollback;
    });
  } catch (err) {
    if (err !== rollback) throw err;
  }

  try {
    await prisma.$transaction(async (tx) => {
      const base = {
        organizationId: org.id,
        type: 'social',
        providerIdentifier: 'buffer-tiktok',
        postingTimes: '[]',
        additionalSettings: '[]',
      };
      const internalId = `buffer-channel-duplicate-${suffix}`;
      await tx.integration.create({
        data: {
          ...base,
          internalId,
          rootInternalId: internalId,
          name: 'duplicate channel original',
          token: encrypt('duplicate-original'),
        },
      });
      await tx.integration.create({
        data: {
          ...base,
          internalId,
          rootInternalId: internalId,
          name: 'duplicate channel copy',
          token: encrypt('duplicate-copy'),
        },
      });
    });
  } catch (err) {
    duplicateRejected = true;
  }
  assert(duplicateRejected, 'organization+channel unique constraint must reject duplicate Buffer channels');

  const leftover = await prisma.integration.count({ where: { internalId: { contains: suffix } } });
  assert(leftover === 0, 'test transaction did not roll back');
  console.log(JSON.stringify({
    ok: true,
    checks: [
      'two distinct projects/customer groups',
      'two buffer-tiktok channels with distinct channel ids',
      'independent encrypted token storage and decryption',
      'duplicate organization+channel rejected',
      'posts/calendar isolation by project',
      'analytics snapshot isolation by project',
      'rollback without persistent test data',
    ],
  }, null, 2));
})().finally(() => prisma.$disconnect());
