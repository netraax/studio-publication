#!/usr/bin/env node
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const { PrismaClient } = require('@prisma/client');

const root = path.resolve(__dirname, '..');
const ticketDir = path.join(root, '.studio-run', 'local-login-tickets');
const backendUrl = (process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3100').replace(/\/$/, '');

const roleRank = { SUPERADMIN: 0, ADMIN: 1, USER: 2 };

async function findStudioMembership(prisma) {
  const integration = await prisma.integration.findFirst({
    where: {
      deletedAt: null,
      disabled: false,
    },
    orderBy: { updatedAt: 'desc' },
    select: {
      organization: {
        select: {
          id: true,
          users: {
            where: { disabled: false },
            select: {
              role: true,
              user: {
                select: {
                  id: true,
                  activated: true,
                  deletedAt: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (integration?.organization) {
    const candidates = integration.organization.users
      .filter((membership) => membership.user?.activated && !membership.user.deletedAt)
      .sort((a, b) => (roleRank[a.role] ?? 9) - (roleRank[b.role] ?? 9));
    if (candidates[0]) {
      return {
        userId: candidates[0].user.id,
        organizationId: integration.organization.id,
      };
    }
  }

  const fallback = await prisma.userOrganization.findFirst({
    where: {
      disabled: false,
      user: {
        activated: true,
        deletedAt: null,
        providerName: 'LOCAL',
      },
      organization: { deletedAt: null },
    },
    orderBy: { createdAt: 'asc' },
    select: { userId: true, organizationId: true },
  });

  if (!fallback) {
    throw new Error('No activated local Postiz user found');
  }

  return fallback;
}

function removeExpiredTickets() {
  if (!fs.existsSync(ticketDir)) return;
  const now = Date.now();
  for (const file of fs.readdirSync(ticketDir)) {
    const fullPath = path.join(ticketDir, file);
    try {
      if (!file.endsWith('.json')) {
        fs.unlinkSync(fullPath);
        continue;
      }
      const record = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      if (!record.expiresAt || Date.parse(record.expiresAt) <= now) {
        fs.unlinkSync(fullPath);
      }
    } catch (err) {
      try { fs.unlinkSync(fullPath); } catch (removeErr) {}
    }
  }
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const membership = await findStudioMembership(prisma);
    fs.mkdirSync(ticketDir, { recursive: true });
    removeExpiredTickets();

    const ticket = crypto.randomBytes(48).toString('hex');
    const ticketHash = crypto.createHash('sha256').update(ticket).digest('hex');
    const record = {
      type: 'studio-local-login',
      userId: membership.userId,
      organizationId: membership.organizationId,
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    };

    fs.writeFileSync(
      path.join(ticketDir, `${ticketHash}.json`),
      JSON.stringify(record),
      { mode: 0o600 }
    );

    process.stdout.write(`${backendUrl}/auth/local-login?ticket=${ticket}\n`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
