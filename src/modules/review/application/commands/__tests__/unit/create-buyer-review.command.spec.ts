import { BadRequestException, ConflictException } from '@nestjs/common';
import { CreateBuyerReviewCommand } from '../../create-buyer-review.command';

describe('CreateBuyerReviewCommand', () => {
  const params = { orderItemId: 'item', rating: 5 };

  it.each([0, 6, 2.5, NaN])('rejects invalid rating %s', async (rating) => {
    const createVerifiedPurchaseReview = jest.fn();
    const command = new CreateBuyerReviewCommand({
      createVerifiedPurchaseReview,
    } as never);

    await expect(
      command.execute('buyer', { ...params, rating }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(createVerifiedPurchaseReview).not.toHaveBeenCalled();
  });

  it('maps a competing submission to a conflict', async () => {
    const command = new CreateBuyerReviewCommand({
      createVerifiedPurchaseReview: jest
        .fn()
        .mockResolvedValue({ kind: 'ALREADY_REVIEWED' }),
    } as never);
    await expect(command.execute('buyer', params)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
