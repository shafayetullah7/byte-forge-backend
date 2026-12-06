import {
  ArgumentsHost,
  HttpStatus,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CustomException } from '../../../exceptions/custom.exception';
import { AppEnvService } from '@/_config/app-env/app-env.service';
import { I18nService } from 'nestjs-i18n';
import { AllExceptionsFilter } from '../../all.exception.filter';
import { ResponseService } from '../../../modules/response/response.service';
import { ErrorCode } from '../../../modules/response/dto/error.schema';

describe('AllExceptionsFilter', () => {
  function capture(exception: unknown, production = false) {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as unknown as ArgumentsHost;
    const env = {
      NODE_ENV: production ? 'production' : 'development',
    } as AppEnvService;
    const i18n = { t: (key: string) => key } as I18nService;
    const filter = new AllExceptionsFilter(new ResponseService(), env, i18n);
    filter.catch(exception, host);
    return { status, json };
  }

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([null, undefined, 'unexpected'])(
    'handles non-Error thrown values (%p)',
    (value) => {
      const { status, json } = capture(value);
      expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({
            code: ErrorCode.INTERNAL_SERVER_ERROR,
            details: 'Unknown error',
          }) as unknown,
        }),
      );
    },
  );

  it('does not classify ordinary Node error codes as database errors', () => {
    const error = Object.assign(new Error('connection failed'), {
      code: 'ECONNRESET',
    });
    const { json } = capture(error);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({
          code: ErrorCode.INTERNAL_SERVER_ERROR,
        }) as unknown,
      }),
    );
  });

  it('preserves nested PostgreSQL unique violation handling', () => {
    const { status } = capture(
      new Error('query failed', {
        cause: { code: '23505' },
      }),
    );
    expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
  });

  it('preserves structured custom validation errors', () => {
    const validationErrors = [
      { field: 'email', message: 'Invalid email', code: 'invalid_format' },
    ];
    const { json } = capture(
      CustomException.validationFailed({ validationErrors }),
    );
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({ validationErrors }) as unknown,
      }),
    );
  });

  it('hides custom server error details but retains the public message', () => {
    const { json } = capture(
      CustomException.databaseError({
        message: 'Operation failed',
        details: 'private connection details',
      }),
      true,
    );
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Operation failed',
        error: expect.objectContaining({
          details: 'message.error.internal',
        }) as unknown,
      }),
    );
  });

  it('maps HTTP 503 and masks internal exception messages in production', () => {
    const { status, json } = capture(
      new ServiceUnavailableException('private provider detail'),
      true,
    );
    expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'message.error.internal',
        error: expect.objectContaining({
          code: ErrorCode.SERVICE_UNAVAILABLE,
          details: 'message.error.internal',
        }) as unknown,
      }),
    );
  });

  it('does not log database query parameters or raw exception stacks', () => {
    const sensitive = 'fixture-secret-value';
    capture(
      new Error('query params: ' + sensitive, { cause: { code: '23505' } }),
      true,
    );
    capture(new Error(sensitive), true);
    expect(Logger.prototype.error).toHaveBeenCalledWith(
      'Database error [23505]',
    );
    expect(Logger.prototype.error).toHaveBeenCalledWith(
      'Unexpected application error',
    );
    expect(
      JSON.stringify(jest.mocked(Logger.prototype.error).mock.calls),
    ).not.toContain(sensitive);
  });

  it('hides unexpected error details in production', () => {
    const { json } = capture(new Error('private detail'), true);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({
          details: 'message.error.internal',
        }) as unknown,
      }),
    );
  });
});
