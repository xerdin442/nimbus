import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { PublicApi } from '@src/common/decorators/auth.decorators';
import { ApiKeyType } from '@src/common/decorators/api-key-type.decorator';
import { CurrentTenant } from '@src/common/decorators/request.decorators';
import { IdempotencyInterceptor } from '@src/common/interceptors/idempotency.interceptor';
import { PaymentProviderAvailableGuard } from '@src/common/guards/payment-provider-available.guard';
import type { TenantContext } from '@src/common/types';
import { ApiErrors } from '@src/docs/errors';
import { CheckoutModel, ReservationModel, SAMPLE_IDS } from '@src/docs/models';
import { API_TAGS } from '@src/docs/openapi';
import { ApiData } from '@src/docs/responses';
import { ReservationsService } from '../../reservations.service';
import { CheckoutDto, CreateReservationDto } from '../../dto/reservation.dto';

const ApiIdempotencyKey = (example: string) =>
  ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description:
      'Any text up to 255 characters, new for each booking step. Send the same one when you retry.',
    schema: { type: 'string', maxLength: 255, example },
  });

/** Storefront booking: secret key only, called from the org's server. */
@ApiTags(API_TAGS.reservations)
@Controller({ path: 'reservations', version: '1' })
@PublicApi()
@ApiKeyType('secret')
export class V1ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  @ApiOperation({
    operationId: 'createReservation',
    summary: 'Reserve seats',
    description:
      'Holds the seats while the customer pays. Snacks can be added and are set aside too. You get all of it or none, no partials. The hold lasts until `expiresAt`, which is 10 minutes away unless the cinema changed it.',
  })
  @ApiIdempotencyKey('booking-1042-hold')
  @ApiData(ReservationModel, {
    status: HttpStatus.CREATED,
    description: 'The reservation, waiting to be paid for.',
  })
  @ApiErrors(
    'Bad Request',
    'Unauthorized',
    'subscription_inactive',
    'secret_key_required',
    'rate_limit_exceeded',
    'ticket_quota_exceeded',
    'Not Found',
    'seats_unavailable',
    'concessions_unavailable',
    'showtime_not_bookable',
    'request_in_progress',
    'idempotency_key_reused',
    'payment_provider_unavailable',
    'payment_webhook_not_verified',
  )
  @Post()
  @UseGuards(PaymentProviderAvailableGuard)
  @UseInterceptors(IdempotencyInterceptor)
  create(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateReservationDto,
  ) {
    return this.reservations.create(tenant, dto);
  }

  @ApiOperation({
    operationId: 'getReservation',
    summary: 'Get a reservation',
    description: 'Its status, seats and, once it’s paid for, its tickets.',
  })
  @ApiParam({ name: 'id', format: 'uuid', example: SAMPLE_IDS.reservation })
  @ApiData(ReservationModel, { description: 'The reservation.' })
  @ApiErrors(
    'Bad Request',
    'Unauthorized',
    'subscription_inactive',
    'secret_key_required',
    'rate_limit_exceeded',
    'Not Found',
  )
  @Get(':id')
  get(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reservations.get(tenant, id);
  }

  @ApiOperation({
    operationId: 'startCheckout',
    summary: 'Start payment',
    description:
      'Opens a Paystack payment for the total. Send the customer to `authorizationUrl`. If they come back without paying, call this again while the seats are still held.',
  })
  @ApiParam({ name: 'id', format: 'uuid', example: SAMPLE_IDS.reservation })
  @ApiIdempotencyKey('booking-1042-pay')
  @ApiData(CheckoutModel, { description: 'Where to send the customer.' })
  @ApiErrors(
    'Bad Request',
    'Unauthorized',
    'subscription_inactive',
    'secret_key_required',
    'rate_limit_exceeded',
    'Not Found',
    'reservation_not_payable',
    'request_in_progress',
    'idempotency_key_reused',
    'payment_provider_rejected',
    'payment_provider_unavailable',
    'payment_webhook_not_verified',
  )
  @Post(':id/checkout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(PaymentProviderAvailableGuard)
  @UseInterceptors(IdempotencyInterceptor)
  checkout(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CheckoutDto,
  ) {
    return this.reservations.checkout(tenant, id, dto);
  }

  @ApiOperation({
    operationId: 'cancelReservation',
    summary: 'Cancel a reservation',
    description:
      'Puts an unpaid reservation’s seats back on sale straight away.',
  })
  @ApiParam({ name: 'id', format: 'uuid', example: SAMPLE_IDS.reservation })
  @ApiData(ReservationModel, { description: 'The cancelled reservation.' })
  @ApiErrors(
    'Bad Request',
    'Unauthorized',
    'subscription_inactive',
    'secret_key_required',
    'rate_limit_exceeded',
    'Not Found',
    'reservation_not_cancellable',
  )
  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reservations.cancel(tenant, id);
  }
}
