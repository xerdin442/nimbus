import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { PublicApi } from '@src/common/decorators/auth.decorators';
import { CurrentTenant } from '@src/common/decorators/request.decorators';
import type { TenantContext } from '@src/common/types';
import { ApiErrors } from '@src/docs/errors';
import {
  MovieModel,
  SAMPLE_IDS,
  SeatMapModel,
  ShowtimeModel,
} from '@src/docs/models';
import { API_TAGS } from '@src/docs/openapi';
import { ApiData } from '@src/docs/responses';
import { ShowtimesService } from '../../showtimes.service';
import { LocalDateQueryDto } from '../../dto/showtime.dto';

/** Catalog reads for storefronts — publishable or secret key. */
@ApiTags(API_TAGS.catalogue)
@Controller({ version: '1' })
@PublicApi()
export class V1ShowtimesController {
  constructor(private readonly showtimes: ShowtimesService) {}

  @ApiOperation({
    operationId: 'listShowtimes',
    summary: 'List showtimes',
    description:
      'One day’s published showtimes at a location, earliest first. Showtimes that have already started are included.',
  })
  @ApiParam({
    name: 'locationId',
    format: 'uuid',
    example: SAMPLE_IDS.location,
  })
  @ApiData(ShowtimeModel, {
    isArray: true,
    description: 'The day’s showtimes.',
  })
  @ApiErrors(
    'Bad Request',
    'Unauthorized',
    'subscription_inactive',
    'rate_limit_exceeded',
    'Not Found',
  )
  @Get('locations/:locationId/showtimes')
  listForLocation(
    @CurrentTenant() tenant: TenantContext,
    @Param('locationId', ParseUUIDPipe) locationId: string,
    @Query() query: LocalDateQueryDto,
  ) {
    return this.showtimes.listPublished(tenant, locationId, query.date);
  }

  @ApiOperation({
    operationId: 'listLocationMovies',
    summary: 'List movies now showing',
    description:
      'Movies with a showtime still to come at a location, in title order.',
  })
  @ApiParam({
    name: 'locationId',
    format: 'uuid',
    example: SAMPLE_IDS.location,
  })
  @ApiData(MovieModel, { isArray: true, description: 'The movies.' })
  @ApiErrors(
    'Bad Request',
    'Unauthorized',
    'subscription_inactive',
    'rate_limit_exceeded',
    'Not Found',
  )
  @Get('locations/:locationId/movies')
  listMovies(
    @CurrentTenant() tenant: TenantContext,
    @Param('locationId', ParseUUIDPipe) locationId: string,
  ) {
    return this.showtimes.listLocationMovies(tenant, locationId);
  }

  @ApiOperation({
    operationId: 'getShowtime',
    summary: 'Get a showtime',
    description:
      'One published showtime, with its prices and how many seats are left.',
  })
  @ApiParam({ name: 'id', format: 'uuid', example: SAMPLE_IDS.showtime })
  @ApiData(ShowtimeModel, { description: 'The showtime.' })
  @ApiErrors(
    'Bad Request',
    'Unauthorized',
    'subscription_inactive',
    'rate_limit_exceeded',
    'Not Found',
  )
  @Get('showtimes/:id')
  get(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.showtimes.getPublished(tenant, id);
  }

  @ApiOperation({
    operationId: 'getSeatMap',
    summary: 'Get the seat map',
    description:
      'Every seat for a showtime: where to draw it, what it costs and whether it’s free. You send these seat ids when you reserve.',
  })
  @ApiParam({ name: 'id', format: 'uuid', example: SAMPLE_IDS.showtime })
  @ApiData(SeatMapModel, { description: 'The seat map.' })
  @ApiErrors(
    'Bad Request',
    'Unauthorized',
    'subscription_inactive',
    'rate_limit_exceeded',
    'Not Found',
  )
  @Get('showtimes/:id/seats')
  seats(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.showtimes.seatMap(tenant, id);
  }
}
