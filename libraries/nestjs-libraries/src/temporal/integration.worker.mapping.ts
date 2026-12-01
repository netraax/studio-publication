export const integrationWorkerMappings = <T extends { identifier: string }>(
  integrations: T[]
) =>
  integrations
    .map((integration) => ({
      integration,
      taskQueue: integration.identifier.split('-')[0],
    }))
    .filter(
      ({ taskQueue }, index, all) =>
        all.findIndex((item) => item.taskQueue === taskQueue) === index
    );
