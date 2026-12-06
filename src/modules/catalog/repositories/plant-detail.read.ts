import { and, eq } from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import type { DrizzleTx } from '@/libs/db/types';
import { productsTable, productSeoTable } from '@/_db/drizzle/schema';

export function findSellerPlantDetail(
  db: DrizzleService,
  shopId: string,
  plantId: string,
  tx?: DrizzleTx,
) {
  return db.getExecutor(tx).query.productsTable.findFirst({
    where: and(
      eq(productsTable.id, plantId),
      eq(productsTable.shopId, shopId),
    ),
    with: {
      thumbnail: {
        columns: { id: true, url: true },
      },
      translations: {
        columns: {
          locale: true,
          name: true,
          description: true,
          shortDescription: true,
        },
      },
      plantDetails: {
        with: {
          category: {
            columns: { id: true, slug: true },
            with: {
              translations: {
                columns: { locale: true, name: true },
              },
            },
          },
          tags: {
            with: {
              tag: {
                columns: { id: true, slug: true },
                with: {
                  translations: {
                    columns: { locale: true, name: true },
                  },
                },
              },
            },
          },
          translations: {
            columns: {
              locale: true,
              commonNames: true,
              origin: true,
              soilType: true,
              toxicityInfo: true,
            },
          },
        },
      },
      careInstructions: {
        columns: {
          id: true,
          lightInstructions: true,
          wateringInstructions: true,
          humidityInstructions: true,
          fertilizerSchedule: true,
          repottingFrequency: true,
          pruningNotes: true,
          commonProblems: true,
          seasonalCare: true,
        },
        with: {
          translations: {
            columns: {
              locale: true,
              lightInstructions: true,
              wateringInstructions: true,
              humidityInstructions: true,
              fertilizerSchedule: true,
              repottingFrequency: true,
              pruningNotes: true,
              commonProblems: true,
              seasonalCare: true,
            },
          },
        },
      },
      variants: {
        with: {
          plantAttributes: true,
          translations: {
            columns: { locale: true, title: true },
          },
          media: {
            with: {
              media: {
                columns: { id: true, url: true },
              },
            },
          },
        },
      },
    },
  });
}

export function findPublicPlantDetail(
  db: DrizzleService,
  slug: string,
) {
  return db.client.query.productsTable.findFirst({
    where: and(
      eq(productsTable.slug, slug),
      eq(productsTable.productType, 'plant'),
      eq(productsTable.status, 'ACTIVE'),
    ),
    with: {
      thumbnail: {
        columns: { id: true, url: true },
      },
      translations: {
        columns: {
          locale: true,
          name: true,
          description: true,
          shortDescription: true,
        },
      },
      plantDetails: {
        with: {
          category: {
            columns: { id: true, slug: true },
            with: {
              translations: {
                columns: { locale: true, name: true },
              },
            },
          },
          tags: {
            with: {
              tag: {
                columns: { id: true, slug: true },
                with: {
                  translations: {
                    columns: { locale: true, name: true },
                  },
                },
              },
            },
          },
          translations: {
            columns: {
              locale: true,
              commonNames: true,
              origin: true,
              soilType: true,
              toxicityInfo: true,
            },
          },
        },
      },
      careInstructions: {
        columns: {
          id: true,
          lightInstructions: true,
          wateringInstructions: true,
          humidityInstructions: true,
          fertilizerSchedule: true,
          repottingFrequency: true,
          pruningNotes: true,
          commonProblems: true,
          seasonalCare: true,
        },
        with: {
          translations: {
            columns: {
              locale: true,
              lightInstructions: true,
              wateringInstructions: true,
              humidityInstructions: true,
              fertilizerSchedule: true,
              repottingFrequency: true,
              pruningNotes: true,
              commonProblems: true,
              seasonalCare: true,
            },
          },
        },
      },
      variants: {
        with: {
          plantAttributes: true,
          translations: {
            columns: { locale: true, title: true },
          },
          media: {
            with: {
              media: {
                columns: { id: true, url: true },
              },
            },
          },
        },
      },
      media: {
        with: {
          media: {
            columns: { id: true, url: true },
          },
        },
      },
    },
  });
}

export async function findPlantSeo(db: DrizzleService, productId: string) {
  const [seo] = await db.client
    .select()
    .from(productSeoTable)
    .where(eq(productSeoTable.productId, productId))
    .execute();
  return seo;
}
