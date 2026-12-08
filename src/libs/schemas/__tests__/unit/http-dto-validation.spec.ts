import { ArgumentMetadata } from '@nestjs/common';
import { z } from 'zod';
import { PendingVerificationsQuerySchema } from '@/modules/shop/controllers/dto/pending-verifications-query.dto';
import { AdminRejectShopDtoSchema } from '@/modules/shop/controllers/dto/admin-reject-shop.dto';
import { loginLocalAdminSchema } from '@/modules/auth/controllers/dto/login.local.admin.dto';
import {
  createNativeSchemaPipe,
  SchemaValidationException,
} from '../../native-schema.pipe';
import { ListProductsQueryDtoSchema } from '@/modules/catalog/controllers/dto/list-products-query.dto';
import { UpdateShopContactDtoSchema } from '@/modules/shop/controllers/dto/update-shop-contact.dto';
import { CreateArticleDtoSchema } from '@/modules/content/controllers/dto/create-article.dto';

describe('HTTP DTO validation contract', () => {
  const pipe = createNativeSchemaPipe();
  const loginMetadata: ArgumentMetadata = {
    type: 'body',
    schema: loginLocalAdminSchema,
  };
  const queryMetadata: ArgumentMetadata = {
    type: 'query',
    schema: ListProductsQueryDtoSchema,
  };

  it('preserves valid login values and strips unknown input fields', async () => {
    const result: unknown = await pipe.transform(
      { email: 'admin@example.com', password: 'test', unexpected: true },
      loginMetadata,
    );
    expect(result).toEqual({ email: 'admin@example.com', password: 'test' });
  });

  it('preserves field-level Zod issues used by the global exception filter', async () => {
    try {
      await pipe.transform({}, loginMetadata);
      throw new Error('Invalid login must not reach the controller');
    } catch (error) {
      expect(error).toBeInstanceOf(SchemaValidationException);
      if (!(error instanceof SchemaValidationException)) throw error;
      expect(error.issues.map(({ path, code }) => ({ path, code }))).toEqual([
        { path: ['email'], code: 'invalid_type' },
        { path: ['password'], code: 'invalid_type' },
      ]);
    }
  });

  it('coerces query numbers and preserves default values', async () => {
    const result: unknown = await pipe.transform(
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

  it('rejects values beyond pagination bounds', async () => {
    await expect(
      pipe.transform({ page: '0', limit: '101' }, queryMetadata),
    ).rejects.toThrow(SchemaValidationException);
  });

  it('rejects oversized search and page values', async () => {
    await expect(
      pipe.transform({ search: 'x'.repeat(256) }, queryMetadata),
    ).rejects.toThrow(SchemaValidationException);
    await expect(
      pipe.transform({ page: '21474837' }, queryMetadata),
    ).rejects.toThrow(SchemaValidationException);
  });

  it('accepts web links and rejects non-web social URL schemes', () => {
    expect(
      UpdateShopContactDtoSchema.safeParse({
        facebook: 'https://www.example.com/shop',
      }).success,
    ).toBe(true);
    expect(
      UpdateShopContactDtoSchema.safeParse({
        facebook: 'mailto:shop@example.com',
      }).success,
    ).toBe(false);
  });

  it('bounds article content', () => {
    expect(
      CreateArticleDtoSchema.safeParse({
        translations: { en: { title: 'Test', body: 'x'.repeat(100001) } },
      }).success,
    ).toBe(false);
  });

  it('does not validate parameters without a schema DTO', async () => {
    const result: unknown = await pipe.transform('unchanged', {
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
      expect(error.issues.map(({ path, code }) => ({ path, code }))).toEqual([
        { path: ['email'], code: 'invalid_type' },
        { path: ['password'], code: 'invalid_type' },
      ]);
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

describe('Admin shop request contracts', () => {
  it('preserves pending-verification default and coerces pagination', () => {
    expect(PendingVerificationsQuerySchema.parse({})).toEqual({
      page: 1,
      limit: 20,
    });
    expect(
      PendingVerificationsQuerySchema.parse({ page: '2', limit: '5' }),
    ).toEqual({ page: 2, limit: 5 });
    expect(
      PendingVerificationsQuerySchema.safeParse({ page: '0', limit: '101' })
        .success,
    ).toBe(false);
  });

  it('rejects missing and short rejection reasons', () => {
    expect(AdminRejectShopDtoSchema.safeParse({}).success).toBe(false);
    expect(
      AdminRejectShopDtoSchema.safeParse({ reason: 'short' }).success,
    ).toBe(false);
    expect(
      AdminRejectShopDtoSchema.parse({ reason: '  Invalid documents  ' }),
    ).toEqual({ reason: 'Invalid documents' });
  });
});
