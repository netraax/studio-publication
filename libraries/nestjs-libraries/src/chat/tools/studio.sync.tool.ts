import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { Injectable } from '@nestjs/common';
import z from 'zod';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';
import { StudioAnalyticsService } from '@gitroom/nestjs-libraries/database/prisma/analytics/analytics.service';

const organizationIdFrom = (context: any) =>
  JSON.parse((context?.requestContext as any)?.get('organization') as string).id;

@Injectable()
export class StudioSyncStatusTool implements AgentToolInterface {
  constructor(private _studioAnalyticsService: StudioAnalyticsService) {}
  name = 'studioSyncStatusTool';

  run() {
    return createTool({
      id: 'studioSyncStatusTool',
      description: 'Read analytics synchronization runs and errors, including whether data is fresh, partial, unsupported or failed.',
      inputSchema: z.object({}),
      outputSchema: z.object({ output: z.any() }),
      mcp: { annotations: { title: 'Studio Sync Status', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        return { output: await this._studioAnalyticsService.syncStatus(organizationIdFrom(context)) };
      },
    });
  }
}

@Injectable()
export class StudioSyncTool implements AgentToolInterface {
  constructor(private _studioAnalyticsService: StudioAnalyticsService) {}
  name = 'studioSyncTool';

  run() {
    return createTool({
      id: 'studioSyncTool',
      description: 'Trigger a manual analytics synchronization from the connected social providers and persist snapshots. This never creates, schedules or publishes content. Use customer to restrict the sync to one project.',
      inputSchema: z.object({
        customer: z.string().optional().describe('Project/customer id from groupList. Omit for all projects.'),
        integrationId: z.string().optional().describe('Optionally restrict to one channel id'),
      }),
      outputSchema: z.object({ output: z.any() }),
      mcp: { annotations: { title: 'Synchronize Studio Analytics', readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true } },
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        return {
          output: await this._studioAnalyticsService.syncOrganization(
            organizationIdFrom(context),
            'manual',
            inputData.integrationId,
            inputData.customer
          ),
        };
      },
    });
  }
}
