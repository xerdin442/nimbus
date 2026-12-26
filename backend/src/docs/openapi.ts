import type { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  getSchemaPath,
  SwaggerModule,
  type OpenAPIObject,
} from '@nestjs/swagger';
import {
  RESERVATION_CANCELLED,
  RESERVATION_CONFIRMED,
  RESERVATION_EXPIRED,
  RESERVATION_REFUNDED,
  TICKET_CHECKED_IN,
} from '@src/common/types/constants';
import {
  WEBHOOK_EVENTS,
  type WebhookEventType,
} from '@src/webhooks/webhook-events';
import {
  ErrorModel,
  ReservationEventDataModel,
  TicketEventDataModel,
} from './models';

const PUBLIC_PREFIX = '/api/v1';

export const API_TAGS = {
  catalogue: 'Catalogue',
  reservations: 'Reservations',
  tickets: 'Tickets',
} as const;

const EVENTS: Record<WebhookEventType, { summary: string; when: string }> = {
  [RESERVATION_CONFIRMED]: {
    summary: 'Reservation confirmed',
    when: 'Someone paid online. Counter sales aren’t sent.',
  },
  [RESERVATION_CANCELLED]: {
    summary: 'Reservation cancelled',
    when: 'It was cancelled before it was paid for.',
  },
  [RESERVATION_EXPIRED]: {
    summary: 'Reservation expired',
    when: 'Time to pay ran out and the seats went back on sale.',
  },
  [RESERVATION_REFUNDED]: {
    summary: 'Reservation refunded',
    when: 'The money is on its way back.',
  },
  [TICKET_CHECKED_IN]: {
    summary: 'Ticket checked in',
    when: 'A ticket was scanned at the door.',
  },
};

const STATUS_AFTER: Partial<Record<WebhookEventType, string>> = {
  [RESERVATION_CONFIRMED]: 'confirmed',
  [RESERVATION_CANCELLED]: 'cancelled',
  [RESERVATION_EXPIRED]: 'expired',
  [RESERVATION_REFUNDED]: 'refunded',
};

type Json = Record<string, unknown>;

const webhookFor = (event: WebhookEventType): Json => ({
  post: {
    operationId: event,
    summary: EVENTS[event].summary,
    description: EVENTS[event].when,
    ...(STATUS_AFTER[event] && {
      'x-reservation-status': STATUS_AFTER[event],
    }),
    parameters: [
      {
        name: 'Nimbus-Signature',
        in: 'header',
        required: true,
        description: 'Proves the request came from Nimbus.',
        schema: { type: 'string', example: 't=1768055000,v1=5f2b…' },
      },
    ],
    requestBody: {
      required: true,
      content: {
        'application/json': {
          schema: {
            type: 'object',
            required: ['event', 'livemode', 'createdAt', 'data'],
            properties: {
              event: { type: 'string', const: event, example: event },
              livemode: { type: 'boolean', example: false },
              createdAt: {
                type: 'string',
                format: 'date-time',
                example: '2027-01-10T14:03:00.000Z',
              },
              data: {
                $ref: getSchemaPath(
                  event === TICKET_CHECKED_IN
                    ? TicketEventDataModel
                    : ReservationEventDataModel,
                ),
              },
            },
          },
        },
      },
    },
    responses: { '2XX': { description: 'You received it.' } },
  },
});

/** Nest writes OpenAPI 3.0's `nullable`; 3.1, which has webhooks, uses JSON Schema's `null` type. */
const toJsonSchema = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(toJsonSchema);
  if (typeof value !== 'object' || value === null) return value;

  const { nullable, ...rest } = Object.fromEntries(
    Object.entries(value).map(([key, child]) => [key, toJsonSchema(child)]),
  );
  if (nullable !== true) return rest;
  if (typeof rest.type === 'string') {
    return { ...rest, type: [rest.type, 'null'] };
  }
  const { allOf, ...others } = rest;
  return { ...others, anyOf: [...(allOf as Json[]), { type: 'null' }] };
};

/** Drops the models only unpublished routes use. */
const reachableSchemas = (roots: unknown, schemas: Record<string, unknown>) => {
  const found = new Set<string>();
  const visit = (value: unknown) => {
    for (const [, name] of JSON.stringify(value).matchAll(
      /"#\/components\/schemas\/([^"]+)"/g,
    )) {
      if (found.has(name)) continue;
      found.add(name);
      visit(schemas[name]);
    }
  };
  visit(roots);
  return Object.fromEntries(
    Object.entries(schemas).filter(([name]) => found.has(name)),
  );
};

/** The public API's OpenAPI document. Dashboard routes stay out of it. */
export const buildOpenApi = (app: INestApplication): OpenAPIObject => {
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setOpenAPIVersion('3.1.0')
      .setTitle('Nimbus API')
      .setDescription(
        'Your website is the box office. Nimbus runs everything behind it.',
      )
      .setVersion('1')
      .addServer(`{host}${PUBLIC_PREFIX}`, undefined, {
        host: {
          default: 'https://api.nimbus.example',
          description: 'Where Nimbus is hosted.',
        },
      })
      .addTag(API_TAGS.catalogue, 'What’s on, where, and which seats are free.')
      .addTag(API_TAGS.reservations, 'Hold seats, take payment and cancel.')
      .addTag(API_TAGS.tickets, 'What the customer shows at the door.')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          description: 'A secret key, or a publishable key for the catalogue.',
        },
        'apiKey',
      )
      .addSecurityRequirements('apiKey')
      .build(),
    {
      extraModels: [
        ErrorModel,
        ReservationEventDataModel,
        TicketEventDataModel,
      ],
      operationIdFactory: (_controller, method) => method,
    },
  );

  const paths = Object.fromEntries(
    Object.entries(document.paths)
      .filter(([path]) => path.startsWith(`${PUBLIC_PREFIX}/`))
      .map(([path, item]) => [path.slice(PUBLIC_PREFIX.length), item]),
  );
  const webhooks = Object.fromEntries(
    WEBHOOK_EVENTS.map((event) => [event, webhookFor(event)]),
  );

  return toJsonSchema({
    ...document,
    paths,
    webhooks,
    components: {
      ...document.components,
      schemas: reachableSchemas(
        [paths, webhooks],
        document.components?.schemas ?? {},
      ),
    },
  }) as OpenAPIObject;
};
