import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { Injectable } from '@nestjs/common';
import z from 'zod';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';
import { StudioAnalyticsService } from '@gitroom/nestjs-libraries/database/prisma/analytics/analytics.service';

const organizationIdFrom = (context: any) =>
  JSON.parse((context?.requestContext as any)?.get('organization') as string).id;

@Injectable()
export class StudioPostsAnalyticsTool implements AgentToolInterface {
  constructor(private _studioAnalyticsService: StudioAnalyticsService) {}
  name = 'studioPostsAnalyticsTool';

  run() {
    return createTool({
      id: 'studioPostsAnalyticsTool',
      description: 'List analyzed publications with real metrics, media, statuses and project/customer information. Supports search, pagination, sorting and project filtering. This is not limited to ten posts per account.',
      inputSchema: z.object({
        customer: z.string().optional().describe('Project/customer id from groupList. Omit for all projects.'),
        network: z.string().optional(),
        integrationId: z.string().optional(),
        period: z.string().optional(),
        start: z.string().optional(),
        end: z.string().optional(),
        search: z.string().optional(),
        status: z.string().optional(),
        sort: z.enum(['date', 'views', 'likes', 'engagement']).optional(),
        order: z.enum(['asc', 'desc']).optional(),
        page: z.number().int().min(0).optional(),
        limit: z.number().int().min(1).max(100).optional(),
      }),
      outputSchema: z.object({ output: z.any() }),
      mcp: { annotations: { title: 'Studio Publications Analytics', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        return {
          output: await this._studioAnalyticsService.listPosts(organizationIdFrom(context), {
            ...inputData,
            customerId: inputData.customer,
          }),
        };
      },
    });
  }
}

@Injectable()
export class StudioPostDetailTool implements AgentToolInterface {
  constructor(private _studioAnalyticsService: StudioAnalyticsService) {}
  name = 'studioPostDetailTool';

  run() {
    return createTool({
      id: 'studioPostDetailTool',
      description: 'Read one publication with all available metrics, persisted performance history, technical errors, media and related cross-network posts for comparison. Use the key/postId/remotePostId returned by studioPostsAnalyticsTool.',
      inputSchema: z.object({ key: z.string().describe('Publication key, local post id or remote Buffer post id') }),
      outputSchema: z.object({ output: z.any() }),
      mcp: { annotations: { title: 'Studio Publication Detail', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        return { output: await this._studioAnalyticsService.postDetail(organizationIdFrom(context), inputData.key) };
      },
    });
  }
}
