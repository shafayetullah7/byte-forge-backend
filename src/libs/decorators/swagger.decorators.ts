import { applyDecorators, Type } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiHeader,
  ApiSecurity,
  ApiExtraModels,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { z } from 'zod';
import { SuccessResponseSchema } from '../modules/response/dto/success.response.dto';
import { PaginatedSuccessResponseSchema } from '../modules/response/dto/paginated.success.response.dto';

/** OIDC access via a bearer header or the application access cookie. */
export const ApiAuth = () =>
  applyDecorators(ApiBearerAuth('JWT-auth'), ApiCookieAuth('userAccessCookie'));

/** Guest carts can start without an existing cookie; middleware issues one. */
export const ApiCartAuth = () =>
  applyDecorators(ApiAuth(), ApiCookieAuth('guestCookie'), ApiSecurity({}));

/** Cart mutations require CSRF even when a bearer token is supplied. */
export const ApiCartCsrf = () =>
  ApiHeader({
    name: 'x-xsrf-token',
    required: false,
    description:
      'Must match the bf-xsrf-token cookie. Form fields xsrf or _csrf are accepted where supported; access-cookie authentication requires the header.',
  });

/** OIDC refresh requires the refresh cookie and matching CSRF token. */
export const ApiUserRefreshAuth = () =>
  applyDecorators(ApiCookieAuth('userRefreshCookie'), ApiCartCsrf());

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

/** Document a schema-backed response including the runtime envelope. */
export const ApiSuccessSchema = (
  status: number,
  data: z.ZodType,
  description: string,
) =>
  ApiResponse({
    status,
    description,
    schema: {
      ...z.toJSONSchema(SuccessResponseSchema.extend({ data }), {
        target: 'openapi-3.0',
      }),
      type: 'object',
    },
  } as Parameters<typeof ApiResponse>[0]);

export const ApiCreatedSuccessSchema = (data: z.ZodType, description: string) =>
  ApiSuccessSchema(201, data, description);

export const ApiPaginatedSuccessSchema = (item: z.ZodType) =>
  ApiOkResponse({
    schema: {
      ...z.toJSONSchema(
        PaginatedSuccessResponseSchema.extend({ data: z.array(item) }),
        { target: 'openapi-3.0' },
      ),
      type: 'object',
    },
  } as Parameters<typeof ApiOkResponse>[0]);
