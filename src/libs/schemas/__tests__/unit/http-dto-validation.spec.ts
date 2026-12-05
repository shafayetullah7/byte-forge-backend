import { ArgumentMetadata } from '@nestjs/common';
import { ZodValidationException, ZodValidationPipe } from 'nestjs-zod';
import { z } from 'zod';
import {
  LoginLocalAdminDto,
  loginLocalAdminSchema,
} from '@/modules/auth/controllers/dto/login.local.admin.dto';
import {
  createNativeSchemaPipe,
  SchemaValidationException,
} from '../../native-schema.pipe';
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
    expect(() => {
      pipe.transform({ page: '0', limit: '101' }, queryMetadata);
    }).toThrow(ZodValidationException);
  });

  it('does not validate parameters without a schema DTO', () => {
    const result: unknown = pipe.transform('unchanged', {
      type: 'param',
      metatype: String,
    });
    expect(result).toBe('unchanged');
  });
});

describe('Native Standard Schema validation pilot', () => {
  const pipe = createNativeSchemaPipe();
  const metadata: ArgumentMetadata = {
    type: 'body',
    schema: loginLocalAdminSchema,
  };

  it('preserves parsed login payload and strips unknown fields', async () => {
    const result: unknown = await pipe.transform(
      { email: 'admin@example.com', password: 'test', extra: true },
      metadata,
    );
    expect(result).toEqual({ email: 'admin@example.com', password: 'test' });
  });

  it('preserves actual Zod issue metadata used by the error filter', async () => {
    try {
      await pipe.transform({}, metadata);
      throw new Error('Native validation must reject invalid login');
    } catch (error) {
      expect(error).toBeInstanceOf(SchemaValidationException);
      if (!(error instanceof SchemaValidationException)) throw error;
      expect(error.issues.map(({ path, code }) => ({ path, code }))).toEqual(
        [
          { path: ['email'], code: 'invalid_type' },
          { path: ['password'], code: 'invalid_type' },
        ],
      );
    }
  });

  it('preserves numeric bounds and nested paths for translated errors', async () => {
    const schema = z.object({
      nested: z.object({ quantity: z.number().min(1).max(5) }),
    });
    const metadata: ArgumentMetadata = { type: 'body', schema };
    for (const [quantity, expected] of [
      [0, { code: 'too_small', minimum: 1 }],
      [6, { code: 'too_big', maximum: 5 }],
    ] as const) {
      try {
        await pipe.transform({ nested: { quantity } }, metadata);
        throw new Error('Native validation must reject out-of-range values');
      } catch (error) {
        if (!(error instanceof SchemaValidationException)) throw error;
        expect(error.issues).toHaveLength(1);
        expect(error.issues[0]).toMatchObject({
          path: ['nested', 'quantity'],
          ...expected,
        });
      }
    }
  });
});
