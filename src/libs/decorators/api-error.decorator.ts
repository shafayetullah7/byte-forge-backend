import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { z } from 'zod';
import {
  ErrorResponseSchema,
  type ErrorResponse,
} from '../modules/response/dto/error.response.dto';
import { ErrorCode } from '../modules/response/dto/error.schema';

const exampleTimestamp = '2026-01-01T00:00:00.000Z';
const statusCodes: Partial<Record<number, ErrorCode>> = {
  400: ErrorCode.VALIDATION_ERROR,
  401: ErrorCode.UNAUTHORIZED,
  403: ErrorCode.FORBIDDEN,
  404: ErrorCode.NOT_FOUND,
  405: ErrorCode.METHOD_NOT_ALLOWED,
  409: ErrorCode.CONFLICT,
  429: ErrorCode.TOO_MANY_REQUESTS,
  500: ErrorCode.INTERNAL_SERVER_ERROR,
  503: ErrorCode.SERVICE_UNAVAILABLE,
};

function createErrorExample(
  status: number,
  description: string,
  errorCode?: string,
): ErrorResponse {
  const requestedCode = Object.values(ErrorCode).find(
    (value) => String(value) === errorCode,
  );
  const code = requestedCode ?? statusCodes[status];
  return {
    success: false,
    statusCode: status,
    message: description,
    error: {
      ...(code ? { code } : {}),
      ...(errorCode && !requestedCode
        ? { details: errorCode }
        : {}),
    },
    timestamp: exampleTimestamp,
  };
}

/** Derive documentation from the canonical runtime response schema. */
export const ApiErrorResponse = (
  status: number,
  description: string,
  errorCode?: string,
  example?: ErrorResponse,
) => {
  const schema = z.toJSONSchema(ErrorResponseSchema, {
    target: 'openapi-3.0',
  });
  return ApiResponse({
    status,
    description,
    schema: {
      ...schema,
      type: 'object',
      example: ErrorResponseSchema.parse(
        example ?? createErrorExample(status, description, errorCode),
      ),
    },
  } as Parameters<typeof ApiResponse>[0]);
};

export const ApiBadRequestResponse = (errorCode?: string) =>
  ApiErrorResponse(
    400,
    'Validation failed',
    errorCode,
    createErrorExample(400, 'Validation failed', errorCode),
  );

export const ApiUnauthorizedResponse = () =>
  ApiErrorResponse(401, 'Authentication required', ErrorCode.UNAUTHORIZED);

export const ApiForbiddenResponse = (message = 'Access denied') =>
  ApiErrorResponse(403, message, ErrorCode.FORBIDDEN);

export const ApiNotFoundResponse = (resource = 'Resource') =>
  ApiErrorResponse(404, `${resource} not found`, ErrorCode.NOT_FOUND);

export const ApiConflictResponse = (message: string, errorCode?: string) =>
  ApiErrorResponse(409, message, errorCode ?? ErrorCode.CONFLICT);

export const ApiUnprocessableResponse = (message: string, errorCode?: string) =>
  ApiErrorResponse(422, message, errorCode);

export const ApiInternalServerErrorResponse = () =>
  ApiErrorResponse(
    500,
    'Internal server error',
    ErrorCode.INTERNAL_SERVER_ERROR,
  );

export const ApiAuthErrors = () =>
  applyDecorators(ApiUnauthorizedResponse(), ApiForbiddenResponse());

export const ApiCommonErrors = (resource?: string) =>
  applyDecorators(
    ApiBadRequestResponse(),
    ApiUnauthorizedResponse(),
    ApiNotFoundResponse(resource),
    ApiInternalServerErrorResponse(),
  );
