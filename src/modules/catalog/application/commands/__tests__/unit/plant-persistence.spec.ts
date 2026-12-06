import {
  productMediaTable,
  productTranslationsTable,
} from '@/_db/drizzle/schema';
import { createProductTranslations } from '../../plant-create.persistence';
import {
  replaceProductTranslations,
  syncThumbnailMedia,
  upsertCareGuide,
} from '../../plant-update.persistence';

describe('plant persistence helpers', () => {
  const translations = [{ locale: 'en' as const, name: 'Plant' }];
  const expected = [
    {
      productId: 'product',
      locale: 'en',
      name: 'Plant',
      description: undefined,
      shortDescription: null,
    },
  ];

  it('inserts product translations using the supplied transaction', async () => {
    const values = jest.fn().mockResolvedValue(undefined);
    const insert = jest.fn().mockReturnValue({ values });
    await createProductTranslations('product', translations, {
      insert,
    } as never);

    expect(insert).toHaveBeenCalledWith(productTranslationsTable);
    expect(values).toHaveBeenCalledWith(expected);
  });

  it('replaces translations by deleting before inserting', async () => {
    const calls: string[] = [];
    const where = jest.fn().mockImplementation(() => {
      calls.push('delete');
      return Promise.resolve();
    });
    const values = jest.fn().mockImplementation(() => {
      calls.push('insert');
      return Promise.resolve();
    });
    const tx = {
      delete: jest.fn().mockReturnValue({ where }),
      insert: jest.fn().mockReturnValue({ values }),
    };
    await replaceProductTranslations('product', translations, tx as never);

    expect(calls).toEqual(['delete', 'insert']);
    expect(tx.delete).toHaveBeenCalledWith(productTranslationsTable);
    expect(tx.insert).toHaveBeenCalledWith(productTranslationsTable);
    expect(values).toHaveBeenCalledWith(expected);
  });

  it('does not rewrite an unchanged thumbnail', async () => {
    const tx = {
      query: {
        productMediaTable: {
          findFirst: jest.fn().mockResolvedValue({ mediaId: 'thumbnail' }),
        },
      },
      delete: jest.fn(),
      insert: jest.fn(),
    };
    await syncThumbnailMedia('product', 'thumbnail', tx as never);
    expect(tx.delete).not.toHaveBeenCalled();
    expect(tx.insert).not.toHaveBeenCalled();
  });

  it('replaces a changed thumbnail using the existing sentinel order', async () => {
    const where = jest.fn().mockResolvedValue(undefined);
    const values = jest.fn().mockResolvedValue(undefined);
    const tx = {
      query: {
        productMediaTable: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'association',
            mediaId: 'old',
          }),
        },
      },
      delete: jest.fn().mockReturnValue({ where }),
      insert: jest.fn().mockReturnValue({ values }),
    };
    await syncThumbnailMedia('product', 'new', tx as never);
    expect(tx.delete).toHaveBeenCalledWith(productMediaTable);
    expect(tx.insert).toHaveBeenCalledWith(productMediaTable);
    expect(values).toHaveBeenCalledWith({
      productId: 'product',
      variantId: null,
      mediaId: 'new',
      displayOrder: -1,
      type: 'image',
    });
  });

  it('does not touch care instructions when the guide is omitted', async () => {
    await expect(
      upsertCareGuide('product', undefined, {} as never),
    ).resolves.toBeUndefined();
  });
});
