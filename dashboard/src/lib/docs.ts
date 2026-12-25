import document from '../../public/openapi.json';
import type { ExampleRequest } from './docs-code';

/** Reads the OpenAPI document the API's own code produces. Server only: it is large. */

interface Schema {
  $ref?: string;
  type?: string | string[];
  format?: string;
  description?: string;
  example?: unknown;
  enum?: string[];
  const?: string;
  default?: unknown;
  minimum?: number;
  maximum?: number;
  maxLength?: number;
  required?: string[];
  properties?: Record<string, Schema>;
  items?: Schema;
  anyOf?: Schema[];
}

interface Parameter {
  name: string;
  in: 'path' | 'query' | 'header';
  required?: boolean;
  description?: string;
  schema: Schema;
  example?: unknown;
}

interface Media {
  schema?: Schema;
  examples?: Record<string, { summary: string }>;
}

interface RawOperation {
  operationId: string;
  summary: string;
  description: string;
  tags?: string[];
  parameters?: Parameter[];
  requestBody?: { content: Record<string, Media> };
  responses: Record<
    string,
    { description: string; content?: Record<string, Media> }
  >;
}

export interface Field {
  name: string;
  type: string;
  description?: string;
  isRequired: boolean;
  options?: string[];
  fields: Field[];
}

export interface ApiErrorInfo {
  code: string;
  status: number;
  meaning: string;
}

export interface Operation {
  id: string;
  method: string;
  path: string;
  title: string;
  description: string;
  request: ExampleRequest;
  parameters: Field[];
  body: Field[];
  success: {
    status: number;
    description: string;
    /** Null for an image. */
    example: unknown;
    fields: Field[];
  };
  errors: ApiErrorInfo[];
}

export interface WebhookInfo {
  event: string;
  when: string;
  example: unknown;
}

const JSON_TYPE = 'application/json';

const spec = document as unknown as {
  tags: { name: string; description: string }[];
  paths: Record<string, Record<string, RawOperation>>;
  webhooks: Record<
    string,
    { post: RawOperation & { 'x-reservation-status'?: string } }
  >;
  components: { schemas: Record<string, Schema> };
};

const resolve = (schema: Schema): Schema => {
  if (schema.$ref) {
    return resolve(spec.components.schemas[schema.$ref.split('/').at(-1)!]);
  }
  // Something or null: what matters is the something.
  return schema.anyOf ? resolve(schema.anyOf[0]) : schema;
};

const sample = (schema: Schema): unknown => {
  if ('example' in schema) return schema.example;
  const { properties, items, ...rest } = resolve(schema);
  if ('example' in rest) return rest.example;
  if (items) return [sample(items)];
  return Object.fromEntries(
    Object.entries(properties ?? {}).map(([name, child]) => [
      name,
      sample(child),
    ]),
  );
};

const typeName = (schema: Schema): string => {
  const { type, format, items } = resolve(schema);
  const [name] = [type ?? 'object'].flat();
  if (items) return `list of ${typeName(items)}s`;
  const isNullable =
    Array.isArray(type) || schema.anyOf?.some(({ type }) => type === 'null');
  return `${format ?? name}${isNullable ? ' or null' : ''}`;
};

const fieldsOf = (schema: Schema): Field[] => {
  const { properties = {}, required = [], items } = resolve(schema);
  if (items) return fieldsOf(items);
  return Object.entries(properties).map(([name, child]) => ({
    name,
    type: typeName(child),
    description: child.description,
    isRequired: required.includes(name),
    options: resolve(child).enum,
    fields: fieldsOf(child),
  }));
};

const TICKETS = [sample({ $ref: 'Ticket' })];
const PAID_AT = '2027-01-10T14:03:00.000Z';

/** What a reservation looks like by the time of each call. */
const LATER: Record<string, Record<string, unknown>> = {
  getReservation: {
    status: 'confirmed',
    confirmedAt: PAID_AT,
    tickets: TICKETS,
  },
  cancelReservation: { status: 'cancelled', cancelledAt: PAID_AT, seats: [] },
};

const examplePath = (path: string, parameters: Parameter[]) => {
  const filled = parameters
    .filter((parameter) => parameter.in === 'path')
    .reduce(
      (url, { name, example, schema }) =>
        url.replace(`{${name}}`, String(example ?? schema.example)),
      path,
    );
  const query = parameters
    .filter((parameter) => parameter.in === 'query')
    .map(({ name, example, schema }) => [
      name,
      String(example ?? schema.example ?? schema.default),
    ]);
  return query.length ? `${filled}?${new URLSearchParams(query)}` : filled;
};

const errorsOf = ({ responses }: RawOperation): ApiErrorInfo[] =>
  Object.entries(responses).flatMap(([status, { content }]) =>
    Object.entries(content?.[JSON_TYPE]?.examples ?? {}).map(
      ([code, { summary }]) => ({
        code,
        status: Number(status),
        meaning: summary,
      }),
    ),
  );

const toOperation = (
  path: string,
  method: string,
  raw: RawOperation,
): Operation => {
  const parameters = raw.parameters ?? [];
  const bodySchema = raw.requestBody?.content[JSON_TYPE].schema;
  const errors = errorsOf(raw);
  const [status, response] = Object.entries(raw.responses).find(([code]) =>
    code.startsWith('2'),
  )!;
  const envelope = response.content?.[JSON_TYPE]?.schema;
  const example = envelope
    ? (sample(envelope) as { data: Record<string, unknown> })
    : null;
  if (example && LATER[raw.operationId]) {
    Object.assign(example, {
      data: { ...example.data, ...LATER[raw.operationId] },
    });
  }

  return {
    id: raw.operationId,
    method: method.toUpperCase(),
    path,
    title: raw.summary,
    description: raw.description,
    request: {
      method: method.toUpperCase(),
      path: examplePath(path, parameters),
      keyType: errors.some(({ code }) => code === 'secret_key_required')
        ? 'secret'
        : 'publishable',
      idempotencyKey: parameters.find(({ name }) => name === 'Idempotency-Key')
        ?.schema.example as string | undefined,
      body: bodySchema && sample(bodySchema),
    },
    parameters: parameters.map(({ name, description, required, schema }) => ({
      name,
      type: typeName(schema),
      description: [
        description,
        schema.default !== undefined && `${schema.default} if left out.`,
        schema.maximum && `Up to ${schema.maximum}.`,
      ]
        .filter(Boolean)
        .join(' '),
      isRequired: Boolean(required),
      fields: [],
    })),
    body: bodySchema ? fieldsOf(bodySchema) : [],
    success: {
      status: Number(status),
      description: response.description,
      example,
      fields: envelope ? fieldsOf(resolve(envelope).properties!.data) : [],
    },
    errors,
  };
};

const OPERATIONS = Object.entries(spec.paths).flatMap(([path, methods]) =>
  Object.entries(methods).map(([method, raw]) => ({
    tag: raw.tags?.[0],
    operation: toOperation(path, method, raw),
  })),
);

/** Every endpoint, in the order a storefront meets them. */
export const API_GROUPS = spec.tags.map(({ name, description }) => ({
  name,
  description,
  operations: OPERATIONS.filter(({ tag }) => tag === name).map(
    ({ operation }) => operation,
  ),
}));

export const operation = (id: string): Operation =>
  OPERATIONS.find(({ operation }) => operation.id === id)!.operation;

/** Every error once, by status. */
export const API_ERRORS = [
  ...new Map(
    OPERATIONS.flatMap(({ operation }) => operation.errors).map((error) => [
      error.code,
      error,
    ]),
  ).values(),
].sort((a, b) => a.status - b.status);

export const WEBHOOKS: WebhookInfo[] = Object.entries(spec.webhooks).map(
  ([event, { post }]) => {
    const example = sample(post.requestBody!.content[JSON_TYPE].schema!) as {
      data: { reservation: Record<string, unknown> };
    };
    const status = post['x-reservation-status'];
    if (status) {
      const { reservation } = example.data;
      const wasPaid = status === 'confirmed' || status === 'refunded';
      example.data = {
        reservation: {
          ...reservation,
          status,
          tickets: wasPaid ? reservation.tickets : [],
        },
      };
    }
    return { event, when: post.description, example };
  },
);
