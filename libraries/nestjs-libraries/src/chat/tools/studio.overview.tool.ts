import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { Injectable } from '@nestjs/common';
import z from 'zod';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';
import { StudioAnalyticsService } from '@gitroom/nestjs-libraries/database/prisma/analytics/analytics.service';

const scopeInput = {
  customer: z.string().optional().describe('Project/customer id from groupList. Omit for all projects.'),
  network: z.string().optional().describe('tiktok, instagram or youtube'),
  integrationId: z.string().optional().describe('Specific channel id'),
  period: z.string().optional().describe('today, 7, 30 or 90. Default 30'),
  start: z.string().optional().describe('Custom period start ISO date'),
  end: z.string().optional().describe('Custom period end ISO date'),
};

const organizationIdFrom = (context: any) =>
  JSON.parse((context?.requestContext as any)?.get('organization') as string).id;

const queryFrom = (inputData: any) => ({
  customerId: inputData.customer,
  network: inputData.network,
  integrationId: inputData.integrationId,
  period: inputData.period,
  start: inputData.start,
  end: inputData.end,
});

@Injectable()
export class StudioOverviewTool implements AgentToolInterface {
  constructor(private _studioAnalyticsService: StudioAnalyticsService) {}
  name = 'studioOverviewTool';

  run() {
    return createTool({
      id: 'studioOverviewTool',
      description: 'Read the real persisted studio dashboard: KPI totals, network/project breakdown, charts from collected snapshots, latest posts, top posts, operational status and synchronization status. Use customer to target one project; omit it for all projects.',
      inputSchema: z.object(scopeInput),
      outputSchema: z.object({ output: z.any() }),
      mcp: { annotations: { title: 'Studio Dashboard Analytics', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        return { output: await this._studioAnalyticsService.overview(organizationIdFrom(context), queryFrom(inputData)) };
      },
    });
  }
}

@Injectable()
export class StudioAdvancedAnalyticsTool implements AgentToolInterface {
  constructor(private _studioAnalyticsService: StudioAnalyticsService) {}
  name = 'studioAdvancedAnalyticsTool';

  run() {
    return createTool({
      id: 'studioAdvancedAnalyticsTool',
      description: 'Read advanced real studio analytics: network comparison, best posts, performance by day/hour and data-volume warnings. Use customer to target one project.',
      inputSchema: z.object(scopeInput),
      outputSchema: z.object({ output: z.any() }),
      mcp: { annotations: { title: 'Studio Advanced Analytics', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        return { output: await this._studioAnalyticsService.advanced(organizationIdFrom(context), queryFrom(inputData)) };
      },
    });
  }
}
