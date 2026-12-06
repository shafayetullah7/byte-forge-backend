import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Error detail for validation errors
 */
export class ErrorDetailDto {
  @ApiProperty({
    example: 'email',
    description: 'Field name that caused the error',
  })
  field!: string;

  @ApiProperty({
    example: 'Invalid email format',
    description: 'Error message',
  })
  message!: string;
}

/**
 * Standard error response schema
 */
export class ErrorResponseDto {
  @ApiProperty({ example: 400, description: 'HTTP status code' })
  statusCode!: number;

  @ApiProperty({ example: 'Validation failed', description: 'Error message' })
  message!: string;

  @ApiPropertyOptional({
    example: 'VALIDATION_ERROR',
    description: 'Error code for programmatic handling',
  })
  errorCode?: string;

  @ApiPropertyOptional({
    type: [ErrorDetailDto],
    description: 'Detailed validation errors',
  })
  details?: ErrorDetailDto[];

  @ApiPropertyOptional({
    example: '2026-03-11T10:00:00Z',
    description: 'Timestamp of the error',
  })
  timestamp?: string;

  @ApiPropertyOptional({
    example: 'POST /api/shops',
    description: 'Request path',
  })
  path?: string;
}

export class PaginationMetaDto {
  @ApiProperty({ example: 1, minimum: 1, type: 'integer' })
  page!: number;

  @ApiProperty({ example: 10, minimum: 1, type: 'integer' })
  limit!: number;

  @ApiProperty({ example: 100, minimum: 0, type: 'integer' })
  total!: number;

  @ApiProperty({ example: 10, minimum: 0, type: 'integer' })
  pages!: number;
}

/** Standard paginated response wrapper matching ResponseService.paginated. */
export class PaginatedResponseDto<T = any> {
  @ApiProperty({ type: 'boolean', example: true, enum: [true] })
  success!: true;

  @ApiProperty({ example: 'Operation successful' })
  message!: string;

  @ApiProperty({ type: [Object], description: 'Array of data items' })
  data!: T[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;

  @ApiProperty({ type: 'string', format: 'date-time' })
  timestamp!: string;

  @ApiPropertyOptional({
    type: 'array',
    items: {
      type: 'object',
      required: ['code'],
      properties: { code: { type: 'string' }, details: { type: 'string' } },
    },
  })
  warnings?: { code: string; details?: string }[];
}

/**
 * Standard success response wrapper
 */
export class SuccessResponseDto<T = any> {
  @ApiProperty({ description: 'Success message' })
  message!: string;

  @ApiPropertyOptional({ description: 'Response data' })
  data?: T;
}
