import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PublicApi } from '@src/common/decorators/auth.decorators';
import { CurrentTenant } from '@src/common/decorators/request.decorators';
import type { TenantContext } from '@src/common/types';
import { ApiErrors } from '@src/docs/errors';
import { LocationModel } from '@src/docs/models';
import { API_TAGS } from '@src/docs/openapi';
import { ApiData } from '@src/docs/responses';
import { LocationsService } from '../../locations.service';

/** GET /api/v1/locations — publishable or secret key. */
@ApiTags(API_TAGS.catalogue)
@Controller({ path: 'locations', version: '1' })
@PublicApi()
export class V1LocationsController {
  constructor(private readonly locations: LocationsService) {}

  @ApiOperation({
    operationId: 'listLocations',
    summary: 'List locations',
    description: 'The cinema’s open locations, in name order.',
  })
  @ApiData(LocationModel, { isArray: true, description: 'The locations.' })
  @ApiErrors('Unauthorized', 'subscription_inactive', 'rate_limit_exceeded')
  @Get()
  list(@CurrentTenant() tenant: TenantContext) {
    return this.locations.listActive(tenant);
  }
}
