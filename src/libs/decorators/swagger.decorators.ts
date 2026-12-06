import { applyDecorators, Type } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiHeader,
  ApiExtraModels,
  ApiOkResponse,
  ApiCreatedResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { z } from 'zod';
import { PaginatedSuccessResponseSchema } from '../modules/response/dto/paginated.success.response.dto';

/**
 * Standard authentication decorator for protected endpoints
 */
export const ApiAuth = () => applyDecorators(ApiBearerAuth('JWT-auth'));

/** AdminAuthGuard accepts an access cookie or a refresh cookie. */
export const ApiAdminAuth = () =>
  applyDecorators(
    ApiCookieAuth('adminAccessCookie'),
    ApiCookieAuth('adminRefreshCookie'),
  );

/** The explicit refresh endpoint requires a refresh cookie and CSRF header. */
export const ApiAdminRefreshAuth = () =>
  applyDecorators(
    ApiCookieAuth('adminRefreshCookie'),
    ApiHeader({
      name: 'x-xsrf-token',
      required: true,
      description: 'Must match the xsrf-token cookie.',
    }),
  );

/**
 * Decorator for paginated responses
 * @param type The DTO type for items in the data array
 */
export const ApiPaginatedResponse = <T>(type: Type<T>) => {
  const schema = z.toJSONSchema(
    PaginatedSuccessResponseSchema.extend({ data: z.array(z.unknown()) }),
    { target: 'openapi-3.0' },
  );

  return applyDecorators(
    ApiExtraModels(type),
    ApiOkResponse({
      schema: {
        ...schema,
        type: 'object',
        properties: {
          ...schema.properties,
          data: {
            type: 'array',
            items: { $ref: getSchemaPath(type) },
          },
        },
      },
    } as Parameters<typeof ApiOkResponse>[0]),
  );
};

/**
 * Decorator for standard OK response with type
 */
export const ApiOkResponseTyped = <T>(type: Type<T>, description?: string) =>
  ApiOkResponse({
    type,
    description: description || 'Operation successful',
  });

/**
 * Decorator for standard Created response with type
 */
export const ApiCreatedResponseTyped = <T>(
  type: Type<T>,
  description?: string,
) =>
  ApiCreatedResponse({
    type,
    description: description || 'Resource created successfully',
  });
