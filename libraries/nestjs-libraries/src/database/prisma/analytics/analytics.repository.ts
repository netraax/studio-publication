import { Injectable } from '@nestjs/common';
import { PrismaRepository } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';

@Injectable()
export class AnalyticsRepository {
  constructor(
    private _syncRun: PrismaRepository<'analyticsSyncRun'>,
    private _channelSnapshot: PrismaRepository<'analyticsChannelSnapshot'>,
    private _postSnapshot: PrismaRepository<'analyticsPostSnapshot'>,
    private _post: PrismaRepository<'post'>
  ) {}

  createRun(data: {
    organizationId: string;
    integrationId?: string;
    trigger: string;
  }) {
    return this._syncRun.model.analyticsSyncRun.create({ data });
  }

  finishRun(id: string, status: string, summary?: any, error?: string) {
    return this._syncRun.model.analyticsSyncRun.update({
      where: { id },
      data: {
        status,
        summary,
        error,
        finishedAt: new Date(),
      },
    });
  }

  latestRuns(organizationId: string, take = 20) {
    return this._syncRun.model.analyticsSyncRun.findMany({
      where: { organizationId },
      orderBy: { startedAt: 'desc' },
      take,
    });
  }

  createChannelSnapshot(data: any) {
    return this._channelSnapshot.model.analyticsChannelSnapshot.create({ data });
  }

  createPostSnapshot(data: any) {
    return this._postSnapshot.model.analyticsPostSnapshot.create({ data });
  }

  postSnapshots(organizationId: string, options: {
    integrationId?: string;
    network?: string;
    before?: Date;
    after?: Date;
    take?: number;
  } = {}) {
    return this._postSnapshot.model.analyticsPostSnapshot.findMany({
      where: {
        organizationId,
        ...(options.integrationId ? { integrationId: options.integrationId } : {}),
        ...(options.network ? { network: options.network } : {}),
        ...(options.before || options.after
          ? {
              capturedAt: {
                ...(options.before ? { lte: options.before } : {}),
                ...(options.after ? { gte: options.after } : {}),
              },
            }
          : {}),
      },
      orderBy: { capturedAt: 'desc' },
      take: options.take || 10000,
    });
  }

  channelSnapshots(organizationId: string, options: {
    integrationId?: string;
    network?: string;
    before?: Date;
    after?: Date;
    take?: number;
  } = {}) {
    return this._channelSnapshot.model.analyticsChannelSnapshot.findMany({
      where: {
        organizationId,
        ...(options.integrationId ? { integrationId: options.integrationId } : {}),
        ...(options.network ? { network: options.network } : {}),
        ...(options.before || options.after
          ? {
              capturedAt: {
                ...(options.before ? { lte: options.before } : {}),
                ...(options.after ? { gte: options.after } : {}),
              },
            }
          : {}),
      },
      orderBy: { capturedAt: 'desc' },
      take: options.take || 2000,
    });
  }

  localPosts(organizationId: string) {
    return this._post.model.post.findMany({
      where: {
        organizationId,
        deletedAt: null,
        parentPostId: null,
      },
      orderBy: { publishDate: 'desc' },
      select: {
        id: true,
        state: true,
        publishDate: true,
        integrationId: true,
        content: true,
        title: true,
        description: true,
        settings: true,
        image: true,
        releaseId: true,
        releaseURL: true,
        error: true,
        group: true,
        createdAt: true,
        integration: {
          select: {
            id: true,
            providerIdentifier: true,
            name: true,
            picture: true,
            profile: true,
            disabled: true,
            refreshNeeded: true,
            customer: true,
          },
        },
      },
    });
  }

  async updateMissingReleaseUrl(
    organizationId: string,
    integrationId: string,
    releaseId: string,
    releaseURL: string
  ) {
    const result = await this._post.model.post.updateMany({
      where: {
        organizationId,
        integrationId,
        releaseId,
        OR: [{ releaseURL: null }, { releaseURL: '' }],
      },
      data: { releaseURL },
    });
    return result.count;
  }
}
