import { Module } from '@nestjs/common';
import { PaymentsModule } from '@src/payments/payments.module';
import { ConcessionOrdersService } from './concession-orders.service';
import { ConcessionsService } from './concessions.service';
import { DashboardConcessionsController } from './controllers/dashboard/concessions.controller';
import { V1ConcessionsController } from './controllers/v1/concessions.controller';

@Module({
  imports: [PaymentsModule],
  controllers: [DashboardConcessionsController, V1ConcessionsController],
  providers: [ConcessionsService, ConcessionOrdersService],
  exports: [ConcessionsService, ConcessionOrdersService],
})
export class ConcessionsModule {}
