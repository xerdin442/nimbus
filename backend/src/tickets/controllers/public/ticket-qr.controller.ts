import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  StreamableFile,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import {
  DAY_SECONDS,
  THROTTLER_MINUTES,
  THROTTLER_SECONDS,
} from '@src/common/util';
import { ticketQrPng } from '../../ticket-qr';
import { verifyTicketToken } from '../../ticket-token';

/**
 * QR pictures for emails, which can't send a key. The signed token in the link is what the code
 * holds, so the picture gives away nothing the link doesn't. Not throttled: mail services load
 * everyone's pictures from a few shared addresses.
 */
@Controller('qr')
@SkipThrottle({ [THROTTLER_SECONDS]: true, [THROTTLER_MINUTES]: true })
export class TicketQrController {
  @Get(':token')
  @Header('Cache-Control', `private, max-age=${DAY_SECONDS}`)
  @Header('Cross-Origin-Resource-Policy', 'cross-origin')
  async png(@Param('token') token: string): Promise<StreamableFile> {
    if (!verifyTicketToken(token)) {
      throw new NotFoundException('Ticket not found');
    }
    return new StreamableFile(await ticketQrPng(token), { type: 'image/png' });
  }
}
