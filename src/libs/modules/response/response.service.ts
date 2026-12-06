import { HttpStatus, Injectable } from '@nestjs/common';
import { SuccessResponse } from './dto/success.response.dto';
import { ErrorResponse } from './dto/error.response.dto';
import { ErrorCode } from './dto/error.schema';
import type {
  PaginatedSuccessResponse,
  ResponsePaginationMeta,
} from './dto/paginated.success.response.dto';
import { WarningDto } from './dto/response.warning.schema';
import type { ResponseValidationError } from './dto/response.validation.error.schema';

@Injectable()
export class ResponseService {
  success<T>(payload: {
    message: string;
    data: T;
    warnings?: WarningDto[];
  }): SuccessResponse<T> {
    return {
      success: true,
      message: payload.message,
      data: payload.data,
      warnings: payload.warnings,
      timestamp: new Date().toISOString(),
    };
  }

  error(payload: {
    message: string;
    statusCode: HttpStatus;
    code?: ErrorCode;
    details?: string;
    warnings?: WarningDto[];
    validationErrors?: ResponseValidationError[];
  }): ErrorResponse {
    return {
      success: false,
      message: payload.message,
      warnings: payload.warnings,
      error: {
        code: payload.code,
        details: payload.details,
        validationErrors: payload.validationErrors,
      },
      statusCode: payload.statusCode,
      timestamp: new Date().toISOString(),
    };
  }

  paginated<T>(payload: {
    message: string;
    data: T[];
    warnings?: WarningDto[];
    meta: Omit<ResponsePaginationMeta, 'pages'>;
  }): PaginatedSuccessResponse<T[]> {
    const {
      meta: { limit, page, total },
    } = payload;

    const { timestamp, ...success } = this.success(payload);

    return {
      ...success,
      meta: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
      timestamp,
    };
  }
}
