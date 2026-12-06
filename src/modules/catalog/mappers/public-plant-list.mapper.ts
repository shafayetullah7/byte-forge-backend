import type {
  readPublicPlantDetails,
  readPublicPlantPage,
} from '../application/queries/public-plant-list.read';
import { mapVariantStockToApi } from './variant-stock.mapper';

export type PublicPlantListItem = {
  id: string;
  slug: string;
  name: string;
  shortDescription: string | null;
  scientificName: string | null;
  commonNames: string | null;
  price: string | null;
  inventoryCount: number;
  inStock: boolean;
  thumbnail: { id: string; url: string } | null;
  category: { id: string; slug: string; name: string | null } | null;
  tags: { id: string; slug: string; name: string | null }[];
  careDifficulty: string | null;
  lightRequirement: string | null;
  wateringFrequency: string | null;
  humidityLevel: string | null;
  growthRate: string | null;
  shop: {
    id: string;
    slug: string;
    name: string;
    logo: { id: string; url: string } | null;
  } | null;
  createdAt: Date;
  updatedAt: Date;
};

type PublicPlantRow = Awaited<
  ReturnType<typeof readPublicPlantPage>
>['rows'][number];
type PublicPlantDetail = Awaited<
  ReturnType<typeof readPublicPlantDetails>
>[number];

export function mapPublicPlantList(
  rows: PublicPlantRow[],
  plantDetails: PublicPlantDetail[],
  lang: string,
): PublicPlantListItem[] {
  const plantDetailMap = new Map(plantDetails.map((d) => [d.productId, d]));

  return rows.map((row) => {
    const plantDetail = plantDetailMap.get(row.productId);
    const catTrans = plantDetail?.category?.translations?.find(
      (t) => t.locale === lang,
    );

    const tags =
      plantDetail?.tags?.map((pt) => {
        const tagTrans = pt.tag?.translations?.find(
          (t) => t.locale === lang,
        );
        return {
          id: pt.tag.id,
          slug: pt.tag.slug,
          name: tagTrans?.name ?? null,
        };
      }) ?? [];

    const stock = mapVariantStockToApi(
      row.availableQuantity,
      row.stockStatus,
    );

    return {
      id: row.productId,
      slug: row.slug,
      name: row.name ?? 'Untitled Plant',
      shortDescription: row.shortDescription ?? null,
      scientificName: row.scientificName ?? null,
      commonNames: row.commonNames ?? null,
      price: row.price ?? null,
      inventoryCount: stock.inventoryCount,
      inStock: stock.inStock,
      thumbnail:
        row.thumbnailId && row.thumbnailUrl
          ? { id: row.thumbnailId, url: row.thumbnailUrl }
          : null,
      category: plantDetail?.category
        ? {
            id: plantDetail.category.id,
            slug: plantDetail.category.slug,
            name: catTrans?.name ?? null,
          }
        : null,
      tags,
      careDifficulty: row.careDifficulty ?? null,
      lightRequirement: row.lightRequirement ?? null,
      wateringFrequency: row.wateringFrequency ?? null,
      humidityLevel: row.humidityLevel ?? null,
      growthRate: row.growthRate ?? null,
      shop: row.shopId
        ? {
            id: row.shopId,
            slug: row.shopSlug ?? '',
            name: row.shopName ?? 'Shop',
            logo:
              row.shopLogoId && row.shopLogoUrl
                ? { id: row.shopLogoId, url: row.shopLogoUrl }
                : null,
          }
        : null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  });
}
