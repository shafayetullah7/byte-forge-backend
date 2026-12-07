import { HttpStatus } from '@nestjs/common';
import { ProductStatusEnum, type TProductStatus } from '@/_db/drizzle/enum';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import { UpdatePlantCommand } from '../../update-plant.command';

describe('UpdatePlantCommand publishing entitlement', () => {
  const shopId = 'shop-1';
  const userId = 'user-1';
  const plantId = 'plant-1';
  const lang = 'en';

  const downstreamError = new Error('Reached media validation');
  const dto = { thumbnailId: 'thumb-1', variants: [] };
  const i18n = { t: jest.fn().mockReturnValue('Subscription required') };
  const subscription = { execute: jest.fn() };
  const media = { checkMediaExistence: jest.fn() };
  const tx = {
    query: { productsTable: { findFirst: jest.fn() } },
    update: jest.fn(),
  };
  const db = {
    transaction: jest.fn(
      async (callback: (innerTx: typeof tx) => Promise<void>) => callback(tx),
    ),
  };
  let command: UpdatePlantCommand;

  beforeEach(() => {
    jest.clearAllMocks();
    subscription.execute.mockResolvedValue({ active: false });
    media.checkMediaExistence.mockRejectedValue(downstreamError);
    command = new UpdatePlantCommand(
      db as never,
      media as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      i18n as never,
      subscription as never,
    );
  });

  function setExistingStatus(status: TProductStatus) {
    tx.query.productsTable.findFirst.mockResolvedValue({
      id: plantId,
      shopId,
      status,
    });
  }

  it.each([ProductStatusEnum.DRAFT, ProductStatusEnum.ARCHIVED])(
    'rejects an inactive shop publishing a %s plant before mutation',
    async (status) => {
      setExistingStatus(status);
      await expect(
        command.execute(
          shopId,
          userId,
          plantId,
          { ...dto, status: ProductStatusEnum.ACTIVE } as never,
          lang,
        ),
      ).rejects.toMatchObject({
        statusCode: HttpStatus.FORBIDDEN,
        errorCode: ErrorCode.SUBSCRIPTION_REQUIRED,
      });
      expect(subscription.execute).toHaveBeenCalledWith(shopId);
      expect(media.checkMediaExistence).not.toHaveBeenCalled();
      expect(tx.update).not.toHaveBeenCalled();
    },
  );

  it('continues normal validation for an entitled shop', async () => {
    setExistingStatus(ProductStatusEnum.DRAFT);
    subscription.execute.mockResolvedValue({ active: true });
    await expect(
      command.execute(
        shopId,
        userId,
        plantId,
        { ...dto, status: ProductStatusEnum.ACTIVE } as never,
        lang,
      ),
    ).rejects.toBe(downstreamError);
    expect(subscription.execute).toHaveBeenCalledWith(shopId);
  });

  it.each([
    [ProductStatusEnum.DRAFT, ProductStatusEnum.DRAFT],
    [ProductStatusEnum.ACTIVE, ProductStatusEnum.ACTIVE],
    [ProductStatusEnum.ACTIVE, ProductStatusEnum.ARCHIVED],
  ] as const)(
    'does not gate non-publishing changes (%s to %s)',
    async (previous, next) => {
      setExistingStatus(previous);
      await expect(
        command.execute(
          shopId,
          userId,
          plantId,
          { ...dto, status: next } as never,
          lang,
        ),
      ).rejects.toBe(downstreamError);
      expect(subscription.execute).not.toHaveBeenCalled();
    },
  );

  it('returns not found for an inaccessible product before evaluating entitlement', async () => {
    tx.query.productsTable.findFirst.mockResolvedValue(null);
    await expect(
      command.execute(
        shopId,
        userId,
        plantId,
        { ...dto, status: ProductStatusEnum.ACTIVE } as never,
        lang,
      ),
    ).rejects.toMatchObject({ statusCode: HttpStatus.NOT_FOUND });
    expect(subscription.execute).not.toHaveBeenCalled();
    expect(tx.update).not.toHaveBeenCalled();
  });
});
