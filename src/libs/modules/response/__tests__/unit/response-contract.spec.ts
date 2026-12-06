import { HttpStatus } from '@nestjs/common';
import { ResponseService } from '../../response.service';
import { PaginatedSuccessResponseSchema } from '../../dto/paginated.success.response.dto';
import { SuccessResponseSchema } from '../../dto/success.response.dto';
import { ErrorResponseSchema } from '../../dto/error.response.dto';
import { ErrorCode } from '../../dto/error.schema';
import { paginate } from '@/libs/utils/pagination.util';

describe('shared response contracts', () => {
  const service = new ResponseService();
  const wire = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

  it.each([
    { total: 0, pages: 0 },
    { total: 21, pages: 3 },
  ])('preserves the nested pagination envelope (%p)', ({ total, pages }) => {
    const response = wire(
      service.paginated({
        message: 'Listed',
        data: [],
        meta: { page: 1, limit: 10, total },
      }),
    );
    expect(response).toEqual({
      success: true,
      message: 'Listed',
      data: [],
      meta: { page: 1, limit: 10, total, pages },
      timestamp: expect.any(String) as unknown,
    });
    expect(PaginatedSuccessResponseSchema.safeParse(response).success).toBe(
      true,
    );
  });

  it('keeps internal pagination separate from the wire contract', () => {
    const result = paginate(['item'], 21, 2, 10);
    expect(result.meta).toEqual({
      page: 2,
      limit: 10,
      total: 21,
      totalPages: 3,
      hasNext: true,
      hasPrevious: true,
    });
    const response = wire(service.paginated({ message: 'Listed', ...result }));
    expect(response).toMatchObject({
      meta: { page: 2, limit: 10, total: 21, pages: 3 },
    });
    expect(response).not.toHaveProperty('meta.totalPages');
    expect(response).not.toHaveProperty('meta.hasNext');
    expect(response).not.toHaveProperty('meta.hasPrevious');
  });

  it('preserves shared warnings on every response variant', () => {
    const warnings = [{ code: 'FIXTURE', details: 'A warning' }];
    const responses = [
      service.success({ message: 'Done', data: null, warnings }),
      service.paginated({
        message: 'Listed',
        data: [],
        meta: { page: 1, limit: 10, total: 0 },
        warnings,
      }),
      service.error({
        message: 'Invalid',
        statusCode: HttpStatus.BAD_REQUEST,
        warnings,
      }),
    ];
    expect(SuccessResponseSchema.parse(wire(responses[0])).warnings).toEqual(
      warnings,
    );
    expect(
      PaginatedSuccessResponseSchema.parse(wire(responses[1])).warnings,
    ).toEqual(warnings);
    expect(ErrorResponseSchema.parse(wire(responses[2])).warnings).toEqual(
      warnings,
    );
  });

  it('preserves null success data and optional warnings', () => {
    const response = wire(
      service.success({
        message: 'Done',
        data: null,
        warnings: [{ code: 'FIXTURE' }],
      }),
    );
    expect(SuccessResponseSchema.safeParse(response).success).toBe(true);
    expect(response).toMatchObject({
      success: true,
      data: null,
      warnings: [{ code: 'FIXTURE' }],
    });
  });

  it('preserves the nested error and validation metadata', () => {
    const response = wire(
      service.error({
        message: 'Invalid',
        statusCode: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_ERROR,
        details: 'Invalid input',
        validationErrors: [{ field: 'email', message: 'Required' }],
      }),
    );
    expect(ErrorResponseSchema.safeParse(response).success).toBe(true);
    expect(response).toMatchObject({
      success: false,
      statusCode: 400,
      error: {
        code: ErrorCode.VALIDATION_ERROR,
        details: 'Invalid input',
        validationErrors: [{ field: 'email', message: 'Required' }],
      },
    });
  });
});
