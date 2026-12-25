import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { PublicApi } from '@src/common/decorators/auth.decorators';
import { ApiKeyType } from '@src/common/decorators/api-key-type.decorator';
import { CurrentTenant } from '@src/common/decorators/request.decorators';
import type { TenantContext } from '@src/common/types';
import { ApiErrors } from '@src/docs/errors';
import { SAMPLE_IDS } from '@src/docs/models';
import { API_TAGS } from '@src/docs/openapi';
import { TicketsService } from '../../tickets.service';

@ApiTags(API_TAGS.tickets)
@Controller({ path: 'tickets', version: '1' })
@PublicApi()
@ApiKeyType('secret')
export class V1TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @ApiOperation({
    operationId: 'getTicketQr',
    summary: 'Get a ticket’s QR code',
    description: 'A PNG image of the QR code that staff scan at the door.',
  })
  @ApiParam({ name: 'id', format: 'uuid', example: SAMPLE_IDS.ticket })
  @ApiOkResponse({
    description: 'The image.',
    content: { 'image/png': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiErrors(
    'Bad Request',
    'Unauthorized',
    'subscription_inactive',
    'secret_key_required',
    'rate_limit_exceeded',
    'Not Found',
  )
  @Get(':id/qr')
  qr(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tickets.qrPng(tenant, id);
  }
}
