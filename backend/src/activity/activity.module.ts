import { Global, Module, OnModuleInit } from '@nestjs/common';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import {
  ACTIVITY_PURGE_JOB,
  ACTIVITY_QUEUE,
} from '@src/common/types/constants';
import { DAY_MS } from '@src/common/util';
import { ActivityController } from './activity.controller';
import { ActivityProcessor } from './activity.processor';
import { ActivityService } from './activity.service';

/** Global, so any module whose staff actions are audited can inject ActivityService. */
@Global()
@Module({
  imports: [BullModule.registerQueue({ name: ACTIVITY_QUEUE })],
  controllers: [ActivityController],
  providers: [ActivityService, ActivityProcessor],
  exports: [ActivityService],
})
export class ActivityModule implements OnModuleInit {
  constructor(@InjectQueue(ACTIVITY_QUEUE) private readonly queue: Queue) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      ACTIVITY_PURGE_JOB,
      { every: DAY_MS },
      { name: ACTIVITY_PURGE_JOB, data: {}, opts: { removeOnComplete: true } },
    );
  }
}
