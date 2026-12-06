import { HttpStatus } from '@nestjs/common';
import { ResponseService } from '../../response.service';
import { PaginatedSuccessResponseSchema } from '../../dto/paginated.success.response.dto';
import { SuccessResponseSchema } from '../../dto/success.response.dto';
import { ErrorResponseSchema } from '../../dto/error.response.dto';
import { ErrorCode } from '../../dto/error.schema';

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
