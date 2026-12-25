import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PublicApi } from '@src/common/decorators/auth.decorators';
import { CurrentTenant } from '@src/common/decorators/request.decorators';
import { PaginationDto } from '@src/common/dto/pagination.dto';
import type { TenantContext } from '@src/common/types';
import { ApiErrors } from '@src/docs/errors';
import { MovieModel } from '@src/docs/models';
import { API_TAGS } from '@src/docs/openapi';
import { ApiData } from '@src/docs/responses';
import { MoviesService } from '../../movies.service';

/** GET /api/v1/movies — publishable or secret key. */
@ApiTags(API_TAGS.catalogue)
@Controller({ path: 'movies', version: '1' })
@PublicApi()
export class V1MoviesController {
  constructor(private readonly movies: MoviesService) {}

  @ApiOperation({
    operationId: 'listMovies',
    summary: 'List movies',
    description:
      'Every movie the cinema has added, newest first, whether or not it’s showing.',
  })
  @ApiData(MovieModel, { isPaginated: true, description: 'A page of movies.' })
  @ApiErrors(
    'Bad Request',
    'Unauthorized',
    'subscription_inactive',
    'rate_limit_exceeded',
  )
  @Get()
  list(@CurrentTenant() tenant: TenantContext, @Query() query: PaginationDto) {
    return this.movies.list(tenant, query);
  }
}
