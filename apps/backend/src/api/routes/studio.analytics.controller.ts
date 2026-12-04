import { Controller, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { Organization } from '@prisma/client';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import { ApiTags } from '@nestjs/swagger';
import { StudioAnalyticsService } from '@gitroom/nestjs-libraries/database/prisma/analytics/analytics.service';
import { StudioAnalyticsQueryDto, StudioPostsQueryDto } from '@gitroom/nestjs-libraries/dtos/analytics/studio.analytics.dto';

@ApiTags('Studio Analytics')
@Controller('/studio-analytics')
export class StudioAnalyticsController {
  constructor(private _studioAnalyticsService: StudioAnalyticsService) {}

  @Get('/overview')
  overview(@GetOrgFromRequest() org: Organization, @Query() query: StudioAnalyticsQueryDto) {
    return this._studioAnalyticsService.overview(org.id, query);
  }

  @Get('/posts')
  posts(@GetOrgFromRequest() org: Organization, @Query() query: StudioPostsQueryDto) {
    return this._studioAnalyticsService.listPosts(org.id, query);
  }

  @Get('/posts/:key')
  async postDetail(@GetOrgFromRequest() org: Organization, @Param('key') key: string) {
    const post = await this._studioAnalyticsService.postDetail(org.id, key);
    if (!post) throw new NotFoundException('Publication introuvable');
    return post;
  }

  @Get('/advanced')
  advanced(@GetOrgFromRequest() org: Organization, @Query() query: StudioAnalyticsQueryDto) {
    return this._studioAnalyticsService.advanced(org.id, query);
  }

  @Get('/capabilities')
  capabilities(@GetOrgFromRequest() org: Organization) {
    return this._studioAnalyticsService.capabilities(org.id);
  }

  @Get('/sync-status')
  syncStatus(@GetOrgFromRequest() org: Organization) {
    return this._studioAnalyticsService.syncStatus(org.id);
  }

  @Post('/sync')
  sync(@GetOrgFromRequest() org: Organization, @Query() query: StudioAnalyticsQueryDto) {
    return this._studioAnalyticsService.syncOrganization(org.id, 'manual', query.integrationId, query.customerId);
  }
}
