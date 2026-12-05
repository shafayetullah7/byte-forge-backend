import type { DrizzleTx } from '@/libs/db/types';
import { GetAdminCategoryByIdQuery } from '../../get-admin-category-by-id.query';

describe('GetAdminCategoryByIdQuery transaction propagation', () => {
  it('reads category, parent, translations and children from the same transaction', async () => {
    const tx = {} as DrizzleTx;
    const repository = {
      findOne: jest.fn().mockResolvedValue({ id: 'category' }),
    };
    const adminRepository = {
      getImmediateParentId: jest.fn().mockResolvedValue('parent'),
      listTranslations: jest
        .fn()
        .mockResolvedValueOnce([{ locale: 'en', name: 'Parent' }])
        .mockResolvedValueOnce([{ locale: 'en', name: 'Updated category' }]),
      listChildren: jest.fn().mockResolvedValue([{ id: 'child' }]),
      listTranslationsByCategoryIds: jest
        .fn()
        .mockResolvedValue([
          { categoryId: 'child', locale: 'en', name: 'Child' },
        ]),
    };
    const query = new GetAdminCategoryByIdQuery(
      repository as never,
      adminRepository as never,
    );

    const result = await query.execute('category', 'en', tx);

    expect(repository.findOne).toHaveBeenCalledWith('category', { tx });
    expect(adminRepository.getImmediateParentId).toHaveBeenCalledWith(
      'category',
      tx,
    );
    expect(adminRepository.listTranslations).toHaveBeenNthCalledWith(
      1,
      'parent',
      tx,
    );
    expect(adminRepository.listTranslations).toHaveBeenNthCalledWith(
      2,
      'category',
      tx,
    );
    expect(adminRepository.listChildren).toHaveBeenCalledWith('category', tx);
    expect(adminRepository.listTranslationsByCategoryIds).toHaveBeenCalledWith(
      ['child'],
      tx,
    );
    expect(result.name).toBe('Updated category');
    expect(result.parentName).toBe('Parent');
    expect(result.children).toEqual([{ id: 'child', name: 'Child' }]);
  });
});
