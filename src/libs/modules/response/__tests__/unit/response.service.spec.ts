import { HttpStatus } from '@nestjs/common';
import { ResponseService } from '../../response.service';
import { ErrorResponseSchema } from '../../dto/error.response.dto';
import { ErrorCode } from '../../dto/error.schema';

describe('ResponseService validation errors', () => {
  it('preserves optional validation issue codes in the response contract', () => {
    const service = new ResponseService();
    const validationErrors = [
      { field: 'email', message: 'Invalid email', code: 'invalid_format' },
      { field: 'name', message: 'Required' },
    ];
    const response = service.error({
      message: 'Validation failed',
      statusCode: HttpStatus.BAD_REQUEST,
      code: ErrorCode.VALIDATION_ERROR,
      validationErrors,
    });

    expect(response.error.validationErrors).toEqual(validationErrors);
    expect(ErrorResponseSchema.parse(response).error.validationErrors).toEqual(
      validationErrors,
    );
  });
});
