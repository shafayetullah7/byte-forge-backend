import { resolveTranslation } from '@/libs/utils/resolve-translation.util';
import { computeCampaignStatus } from '@/libs/utils/compute-campaign-status.util';

type CampaignTranslation = {
  locale: string;
  title: string;
  description: string | null;
};

type CampaignRow = {
  id: string;
  slug: string;
  type: string;
  startDate: Date;
  endDate: Date;
  discountPercent: number | null;
  translations: CampaignTranslation[];
  banner?: { url: string } | null;
  products?: Array<unknown>;
};

export function mapPublicShopCampaign(campaign: CampaignRow, lang: string) {
  const translation = resolveTranslation(campaign.translations, lang);
  return {
    id: campaign.id,
    slug: campaign.slug,
    title: translation?.title ?? '',
    type: campaign.type,
    bannerUrl: campaign.banner?.url ?? '',
    startDate: campaign.startDate.toISOString(),
    endDate: campaign.endDate.toISOString(),
    discountPercent: campaign.discountPercent,
    description: translation?.description ?? '',
    status: computeCampaignStatus(campaign.startDate, campaign.endDate),
    participants: 0,
    views: 0,
    productsIncluded: campaign.products?.length ?? 0,
    ordersGenerated: 0,
    savingsProvided: 0,
    likes: 0,
    bookmarks: 0,
  };
}

export function mapPublicShopCampaignHighlights(campaigns: CampaignRow[]) {
  const now = new Date();
  const twelveMonthsAgo = new Date(now);
  twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);

  const recent = campaigns.filter((c) => c.startDate >= twelveMonthsAgo);

  return {
    campaignsLast12Months: recent.length,
    totalSavingsBdt: 0,
    totalParticipants: 0,
    mostSuccessfulReach: 0,
  };
}
