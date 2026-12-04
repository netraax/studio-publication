import { continueAsNew, proxyActivities, sleep, workflowInfo } from '@temporalio/workflow';
import { AnalyticsActivity } from '@gitroom/orchestrator/activities/analytics.activity';

const { collectAnalyticsSnapshots } = proxyActivities<AnalyticsActivity>({
  startToCloseTimeout: '20 minutes',
  retry: {
    maximumAttempts: 2,
    backoffCoefficient: 1,
    initialInterval: '5 minutes',
  },
});

export async function analyticsSyncWorkflow() {
  let loops = 0;
  await collectAnalyticsSnapshots();
  while (true) {
    await sleep('6 hours');
    if (++loops >= 28 || workflowInfo().historyLength > 1000) {
      return await continueAsNew<typeof analyticsSyncWorkflow>();
    }
    await collectAnalyticsSnapshots();
  }
}
