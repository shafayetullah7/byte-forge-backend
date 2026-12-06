import { ShopContentModerationStatusEnum } from '@/_db/drizzle/enum';
import {
  isDeletableContentStatus,
  isEditableContentStatus,
} from '../../content-moderation-policy';
import {
  assertDeletableArticleStatus,
  assertEditableArticleStatus,
} from '../../article-policy';
import {
  assertDeletableCampaignStatus,
  assertEditableCampaignStatus,
} from '../../campaign-policy';

describe('shared content moderation policy', () => {
  it.each([
    [ShopContentModerationStatusEnum.DRAFT, true, true],
    [ShopContentModerationStatusEnum.REJECTED, true, true],
    [ShopContentModerationStatusEnum.PENDING, false, true],
    [ShopContentModerationStatusEnum.APPROVED, false, false],
    [ShopContentModerationStatusEnum.ARCHIVED, false, true],
  ])('preserves rules for %s', (status, editable, deletable) => {
    expect(isEditableContentStatus(status)).toBe(editable);
    expect(isDeletableContentStatus(status)).toBe(deletable);
    expect(assertEditableArticleStatus(status)).toBe(editable);
    expect(assertEditableCampaignStatus(status)).toBe(editable);
    expect(assertDeletableArticleStatus(status)).toBe(deletable);
    expect(assertDeletableCampaignStatus(status)).toBe(deletable);
  });
});
