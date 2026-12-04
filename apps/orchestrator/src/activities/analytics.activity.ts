import { Injectable } from '@nestjs/common';
import { Activity, ActivityMethod } from 'nestjs-temporal-core';
import { StudioAnalyticsService } from '@gitroom/nestjs-libraries/database/prisma/analytics/analytics.service';

@Injectable()
@Activity()
export class AnalyticsActivity {
  constructor(private _studioAnalyticsService: StudioAnalyticsService) {}

  @ActivityMethod()
  collectAnalyticsSnapshots() {
    return this._studioAnalyticsService.syncAllOrganizations('schedule');
  }
}
