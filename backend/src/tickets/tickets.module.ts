import { Module } from '@nestjs/common';
import { DashboardTicketsController } from './controllers/dashboard/tickets.controller';
import { V1TicketsController } from './controllers/v1/tickets.controller';
import { TicketQrController } from './controllers/public/ticket-qr.controller';
import { TicketsService } from './tickets.service';

@Module({
  controllers: [
    DashboardTicketsController,
    V1TicketsController,
    TicketQrController,
  ],
  providers: [TicketsService],
  exports: [TicketsService],
})
export class TicketsModule {}
