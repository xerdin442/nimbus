import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { NestFactory } from '@nestjs/core';
import type { OpenAPIObject } from '@nestjs/swagger';
import { AppModule } from '@src/app.module';
import { configureApp } from '@src/app.setup';
import { buildOpenApi } from './openapi';

/** The dashboard's /docs page is built from this copy, and serves it for download. */
const PUBLISHED = join(__dirname, '../../../dashboard/public/openapi.json');

describe('OpenAPI document', () => {
  let document: OpenAPIObject;

  beforeAll(async () => {
    // Preview mode reads the routes without connecting to anything.
    const app = await NestFactory.create(AppModule, {
      preview: true,
      logger: false,
    });
    document = buildOpenApi(configureApp(app));
  });

  it('matches the published copy (run `npm run docs:write` after changing the public API)', () => {
    if (process.env.WRITE_DOCS === 'true') {
      writeFileSync(PUBLISHED, `${JSON.stringify(document, null, 2)}\n`);
    }
    expect(JSON.parse(readFileSync(PUBLISHED, 'utf8'))).toEqual(
      JSON.parse(JSON.stringify(document)),
    );
  });

  it('covers the public API and nothing else', () => {
    expect(Object.keys(document.paths).sort()).toEqual([
      '/locations',
      '/locations/{locationId}/concessions',
      '/locations/{locationId}/movies',
      '/locations/{locationId}/showtimes',
      '/movies',
      '/reservations',
      '/reservations/{id}',
      '/reservations/{id}/cancel',
      '/reservations/{id}/checkout',
      '/showtimes/{id}',
      '/showtimes/{id}/seats',
      '/tickets/{id}/qr',
    ]);
  });

  it('describes every operation', () => {
    const operations = Object.values(document.paths).flatMap((item) =>
      [item.get, item.post].filter((operation) => operation !== undefined),
    );
    for (const { operationId, summary, description, tags } of operations) {
      expect({ operationId, summary, description, tags }).toEqual({
        operationId: expect.any(String),
        summary: expect.any(String),
        description: expect.any(String),
        tags: [expect.any(String)],
      });
    }
    const ids = operations.map(({ operationId }) => operationId);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
