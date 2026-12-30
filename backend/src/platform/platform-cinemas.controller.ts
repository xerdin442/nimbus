import { Controller, Get, Query } from '@nestjs/common';
import { PlatformOnly } from '@src/common/decorators/auth.decorators';
import { CinemaSearchDto } from './dto/platform.dto';
import { PlatformCinemasService } from './platform-cinemas.service';

@PlatformOnly()
@Controller('platform/cinemas')
export class PlatformCinemasController {
  constructor(private readonly cinemas: PlatformCinemasService) {}

  /** The first ten whose name matches, for choosing who a plan is for. */
  @Get()
  search(@Query() { search }: CinemaSearchDto) {
    return this.cinemas.search(search);
  }
}
