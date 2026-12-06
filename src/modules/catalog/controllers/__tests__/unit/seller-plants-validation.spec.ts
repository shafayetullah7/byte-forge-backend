import { SellerPlantsController } from '../../seller-plants.controller';
import { SchemaValidationException } from '@/libs/schemas/native-schema.pipe';
import type { TAuthenticUser } from '@/libs/types';
import { UpdatePlantDtoSchema } from '../../dto/update-plant.dto';

describe('seller plant update validation', () => {
  const user = { user: { id: 'owner' } } as TAuthenticUser;
  const params = { id: '00000000-0000-4000-8000-000000000001' };
  const variant = {
    price: 12,
    isBase: true,
    translations: { en: {}, bn: {} },
  };
  const full = {
    translations: [{ locale: 'en', name: 'Test plant' }],
    plantDetails: {
      categoryId: '00000000-0000-4000-8000-000000000002',
      lightRequirement: 'MEDIUM',
      wateringFrequency: 'WEEKLY',
      humidityLevel: 'MEDIUM',
      careDifficulty: 'BEGINNER',
      translations: { en: {}, bn: {} },
    },
    variants: [variant],
  };

  function setup() {
    const update = { execute: jest.fn().mockResolvedValue(undefined) };
    const status = { execute: jest.fn().mockResolvedValue({}) };
    const getPlant = { executeForShop: jest.fn().mockResolvedValue({}) };
    const shop = {
      getShopByOwnerId: jest.fn().mockResolvedValue({ id: 'shop' }),
    };
    const controller = new SellerPlantsController(
      {} as never,
      getPlant as never,
      {} as never,
      update as never,
      status as never,
      {} as never,
      {} as never,
      {} as never,
      shop as never,
      { success: jest.fn() } as never,
      { t: jest.fn().mockReturnValue('message') } as never,
    );
    return { controller, update, status };
  }

  it.each([null, [], { status: 'UNKNOWN' }, { variants: [] }])(
    'rejects invalid input before invoking the commands',
    async (body: unknown) => {
      const { controller, update, status } = setup();
      await expect(
        controller.updatePlant(params, body, user, 'en'),
      ).rejects.toBeInstanceOf(SchemaValidationException);
      expect(update.execute).not.toHaveBeenCalled();
      expect(status.execute).not.toHaveBeenCalled();
    },
  );

  it('routes a valid status-only update', async () => {
    const { controller, update, status } = setup();
    await controller.updatePlant(params, { status: 'DRAFT' }, user, 'en');
    expect(status.execute).toHaveBeenCalledWith(
      'owner',
      params.id,
      'DRAFT',
      'en',
    );
    expect(update.execute).not.toHaveBeenCalled();
  });

  it('passes only parsed fields and does not default omitted status', async () => {
    const { controller, update } = setup();
    await controller.updatePlant(
      params,
      { ...full, shopId: 'foreign-shop' },
      user,
      'en',
    );
    expect(update.execute).toHaveBeenCalledWith(
      'shop',
      'owner',
      params.id,
      expect.not.objectContaining({ shopId: 'foreign-shop', status: 'DRAFT' }),
      'en',
    );
    expect(UpdatePlantDtoSchema.parse(full).status).toBeUndefined();
  });

  it('rejects duplicate existing variant IDs', () => {
    expect(
      UpdatePlantDtoSchema.safeParse({
        ...full,
        variants: [
          { ...variant, id: params.id },
          { ...variant, id: params.id, isBase: false },
        ],
      }).success,
    ).toBe(false);
  });
});
