import { initializeSentry } from '@gitroom/nestjs-libraries/sentry/initialize.sentry';
initializeSentry('orchestrator', true);
import 'source-map-support/register';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
dayjs.extend(utc);

import { NestFactory } from '@nestjs/core';
import { AppModule } from '@gitroom/orchestrator/app.module';
import * as dns from 'node:dns';
dns.setDefaultResultOrder('ipv4first');


function installEcoShutdownControl(app: any) {
  const token = process.env.STUDIO_ECO_CONTROL_TOKEN;
  if (!token) return;

  app.use('/eco-control/shutdown', (req: any, res: any) => {
    const remote = req.socket?.remoteAddress || '';
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote);
    if (
      req.method !== 'POST' ||
      !local ||
      req.headers['x-studio-eco-token'] !== token
    ) {
      res.status(403).json({ status: 'forbidden' });
      return;
    }

    res.status(202).json({ status: 'closing' });
    setImmediate(() => {
      void app
        .close()
        .then(() => process.exit(0))
        .catch((error: unknown) => {
          console.error('Eco shutdown close failed', error);
          process.exit(1);
        });
    });
  });
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  installEcoShutdownControl(app);
  const port = process.env.ORCHESTRATOR_PORT || 3002;
  await app.listen(port);
  console.log(`Orchestrator health check listening on port ${port}`);
}


bootstrap();
