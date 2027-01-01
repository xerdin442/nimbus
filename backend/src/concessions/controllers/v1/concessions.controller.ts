import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { PublicApi } from '@src/common/decorators/auth.decorators';
import { CurrentTenant } from '@src/common/decorators/request.decorators';
import type { TenantContext } from '@src/common/types';
import { ApiErrors } from '@src/docs/errors';
import { ConcessionItemModel, SAMPLE_IDS } from '@src/docs/models';
import { API_TAGS } from '@src/docs/openapi';
import { ApiData } from '@src/docs/responses';
import { ConcessionsService } from '../../concessions.service';

/** GET /v1/locations/:locationId/concessions — publishable or secret key. */
@ApiTags(API_TAGS.catalogue)
@Controller({ path: 'locations/:locationId/concessions', version: '1' })
@PublicApi()
export class V1ConcessionsController {
  constructor(private readonly concessions: ConcessionsService) {}

  @ApiOperation({
    operationId: 'listConcessions',
    summary: 'List snacks',
    description:
      'A location’s popcorn, drinks and snacks. Customers can add them when they reserve seats.',
  })
  @ApiParam({
    name: 'locationId',
    format: 'uuid',
    example: SAMPLE_IDS.location,
  })
  @ApiData(ConcessionItemModel, { isArray: true, description: 'The menu.' })
  @ApiErrors(
    'Bad Request',
    'Unauthorized',
    'subscription_inactive',
    'rate_limit_exceeded',
    'Not Found',
  )
  @Get()
  list(
    @CurrentTenant() tenant: TenantContext,
    @Param('locationId', ParseUUIDPipe) locationId: string,
  ) {
    return this.concessions.listPublic(tenant, locationId);
  }
}
