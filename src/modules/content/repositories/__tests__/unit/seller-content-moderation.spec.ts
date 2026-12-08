import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { ShopContentModerationStatusEnum } from '@/_db/drizzle/enum';
import { ArticleRepository } from '../../article.repository';
import { CampaignRepository } from '../../campaign.repository';

describe('seller content moderation write scope', () => {
  const repositories = [
    ['article', ArticleRepository],
    ['campaign', CampaignRepository],
  ] as const;

  it.each(repositories)(
    'scopes %s submission and archival to the seller shop',
    async (_kind, Repository) => {
      const returning = jest.fn().mockResolvedValue([]);
      const where = jest
        .fn<{ returning: typeof returning }, [SQL]>()
        .mockReturnValue({ returning });
      const set = jest.fn().mockReturnValue({ where });
      const update = jest.fn().mockReturnValue({ set });
      const tx = { update } as never;
      const repository = new Repository({} as never);

      await expect(
        repository.updateSellerModerationStatus(
          'shop-a',
          'foreign-content',
          ShopContentModerationStatusEnum.PENDING,
          tx,
        ),
      ).resolves.toBeUndefined();
      await expect(
        repository.updateSellerModerationStatus(
          'shop-a',
          'foreign-content',
          ShopContentModerationStatusEnum.ARCHIVED,
          tx,
        ),
      ).resolves.toBeUndefined();

      expect(where).toHaveBeenCalledTimes(2);
      for (const [condition] of where.mock.calls) {
        const query = new PgDialect().sqlToQuery(condition);
        expect(query.sql).toContain('"shop_id"');
        expect(query.params).toEqual(['foreign-content', 'shop-a']);
      }
      expect(set).toHaveBeenNthCalledWith(1, {
        moderationStatus: ShopContentModerationStatusEnum.PENDING,
        rejectedReason: null,
      });
      expect(set).toHaveBeenNthCalledWith(2, {
        moderationStatus: ShopContentModerationStatusEnum.ARCHIVED,
        rejectedReason: undefined,
      });
    },
  );
});
