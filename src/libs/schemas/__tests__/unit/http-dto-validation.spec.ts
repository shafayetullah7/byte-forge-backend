import { ArgumentMetadata } from '@nestjs/common';
import { ZodValidationException, ZodValidationPipe } from 'nestjs-zod';
import { z } from 'zod';
import { LoginLocalAdminDto } from '@/modules/auth/controllers/dto/login.local.admin.dto';
import { ListProductsQueryDto } from '@/modules/catalog/controllers/dto/list-products-query.dto';

describe('HTTP DTO validation contract', () => {
  const pipe = new ZodValidationPipe();
  const loginMetadata: ArgumentMetadata = {
    type: 'body',
    metatype: LoginLocalAdminDto,
  };
  const queryMetadata: ArgumentMetadata = {
    type: 'query',
    metatype: ListProductsQueryDto,
  };

  it('preserves valid login values and strips unknown input fields', () => {
    const result: unknown = pipe.transform(
      { email: 'admin@example.com', password: 'test', unexpected: true },
      loginMetadata,
    );
    expect(result).toEqual({ email: 'admin@example.com', password: 'test' });
  });

  it('preserves field-level Zod issues used by the global exception filter', () => {
    try {
      pipe.transform({}, loginMetadata);
      throw new Error('Invalid login must not reach the controller');
    } catch (error) {
      expect(error).toBeInstanceOf(ZodValidationException);
      if (!(error instanceof ZodValidationException)) throw error;
      const zodError: unknown = error.getZodError();
      expect(zodError).toBeInstanceOf(z.ZodError);
      if (!(zodError instanceof z.ZodError)) throw error;
      expect(zodError.issues.map(({ path, code }) => ({ path, code }))).toEqual(
        [
          { path: ['email'], code: 'invalid_type' },
          { path: ['password'], code: 'invalid_type' },
        ],
      );
    }
  });

  it('coerces query numbers and preserves default values', () => {
    const result: unknown = pipe.transform(
      { page: '2', limit: '5' },
      queryMetadata,
    );
    expect(result).toEqual({
      page: 2,
      limit: 5,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
  });

  it('rejects values beyond pagination bounds', () => {
    expect(() =>
      void pipe.transform({ page: '0', limit: '101' }, queryMetadata),
    ).toThrow(ZodValidationException);
  });

  it('does not validate parameters without a schema DTO', () => {
    const result: unknown = pipe.transform('unchanged', {
      type: 'param',
      metatype: String,
    });
    expect(result).toBe('unchanged');
  });
});
