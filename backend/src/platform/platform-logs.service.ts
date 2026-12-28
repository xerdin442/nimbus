import { Injectable } from '@nestjs/common';
import { desc } from 'drizzle-orm';
import { DbService } from '@src/db/db.service';
import { platformLogs } from '@src/db/schema';
import type { PlatformLog } from '@src/db/schema/types';
import type { PaginationDto } from '@src/common/dto/pagination.dto';
import type { Database, PaginatedResult, Transaction } from '@src/common/types';

@Injectable()
export class PlatformLogsService {
  constructor(private readonly db: DbService) {}

  /** Pass the transaction of the change, so neither is saved without the other. */
  async record(
    db: Database | Transaction,
    entry: Pick<PlatformLog, 'action' | 'actorEmail' | 'target'> &
      Partial<Pick<PlatformLog, 'details'>>,
  ): Promise<void> {
    await db.insert(platformLogs).values(entry);
  }

  async list({
    page = 1,
    limit = 20,
  }: PaginationDto): Promise<PaginatedResult<PlatformLog>> {
    const [total, data] = await Promise.all([
      this.db.client.$count(platformLogs),
      this.db.client
        .select()
        .from(platformLogs)
        .orderBy(desc(platformLogs.createdAt), desc(platformLogs.id))
        .limit(limit)
        .offset((page - 1) * limit),
    ]);
    const totalPages = Math.ceil(total / limit);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }
}
