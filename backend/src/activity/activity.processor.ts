import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@src/common/logger';
import { ACTIVITY_QUEUE } from '@src/common/types/constants';
import { pluralize } from '@src/common/util';
import { ActivityService } from './activity.service';

@Processor(ACTIVITY_QUEUE)
export class ActivityProcessor extends WorkerHost {
  private readonly logger = Logger(ActivityProcessor.name);

  constructor(private readonly activity: ActivityService) {
    super();
  }

  async process(): Promise<void> {
    const purged = await this.activity.purgeExpired();

    if (purged) {
      this.logger.info(
        `Purged ${purged} expired ${pluralize('activity log', purged)}`,
      );
    }
  }
}
