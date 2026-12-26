import { applyDecorators, HttpStatus, type Type } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import { PageMetaModel } from './models';

interface ApiDataOptions {
  description: string;
  status?: HttpStatus;
  isArray?: boolean;
  /** A page of results, with `meta` beside `data`. */
  isPaginated?: boolean;
}

/** Documents a successful answer: `model` inside the `data` envelope every response has. */
export const ApiData = (
  model: Type,
  { description, status, isArray, isPaginated }: ApiDataOptions,
) => {
  const ref = { $ref: getSchemaPath(model) };
  const data =
    isArray || isPaginated ? { type: 'array' as const, items: ref } : ref;

  return applyDecorators(
    ApiExtraModels(model, PageMetaModel),
    ApiResponse({
      status: status ?? HttpStatus.OK,
      description,
      content: {
        'application/json': {
          schema: {
            type: 'object',
            required: isPaginated ? ['data', 'meta'] : ['data'],
            properties: {
              data,
              ...(isPaginated && {
                meta: { $ref: getSchemaPath(PageMetaModel) },
              }),
            },
          },
        },
      },
    }),
  );
};
