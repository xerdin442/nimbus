import { Injectable, NotFoundException } from '@nestjs/common';
import { asc, eq, ilike, or } from 'drizzle-orm';
import { DbService } from '@src/db/db.service';
import { organizations } from '@src/db/schema';
import type { PlatformCinema } from '@src/common/types';

const SEARCH_LIMIT = 10;

export const CINEMA_COLUMNS = {
  id: organizations.id,
  name: organizations.name,
  slug: organizations.slug,
};

@Injectable()
export class PlatformCinemasService {
  constructor(private readonly db: DbService) {}

  search(text = ''): Promise<PlatformCinema[]> {
    const pattern = `%${text.trim().replace(/[\\%_]/g, '\\$&')}%`;
    return this.db.client
      .select(CINEMA_COLUMNS)
      .from(organizations)
      .where(
        or(
          ilike(organizations.name, pattern),
          ilike(organizations.slug, pattern),
        ),
      )
      .orderBy(asc(organizations.name), asc(organizations.slug))
      .limit(SEARCH_LIMIT);
  }

  async get(id: string): Promise<PlatformCinema> {
    const [cinema] = await this.db.client
      .select(CINEMA_COLUMNS)
      .from(organizations)
      .where(eq(organizations.id, id));
    if (!cinema) throw new NotFoundException('Cinema not found');
    return cinema;
  }
}
