import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ReportSellerReviewCommand } from '../../report-seller-review.command';

describe('ReportSellerReviewCommand', () => {
  function setup() {
    const report = { id: 'report', status: 'OPEN' };
    const repository = {
      createReviewReport: jest.fn().mockResolvedValue(report),
    };
    const shops = {
      getShopByOwnerId: jest.fn().mockResolvedValue({ id: 'shop' }),
    };
    const command = new ReportSellerReviewCommand(
      repository as never,
      shops as never,
    );
    return { command, repository, shops, report };
  }

  it('returns the existing open report without creating a second result', async () => {
    const { command, repository, report } = setup();
    await expect(
      command.execute('seller', 'review', { reason: '  Spam  ' }),
    ).resolves.toEqual(report);
    expect(repository.createReviewReport).toHaveBeenCalledWith({
      reviewId: 'review',
      reportedBySellerUserId: 'seller',
      reason: 'Spam',
      details: undefined,
    });
  });

  it('rejects a review outside the seller shop', async () => {
    const { command, repository } = setup();
    repository.createReviewReport.mockResolvedValueOnce(null);
    await expect(
      command.execute('seller', 'review', { reason: 'Spam' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects a blank reason before writing', async () => {
    const { command, repository } = setup();
    await expect(
      command.execute('seller', 'review', { reason: '  ' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.createReviewReport).not.toHaveBeenCalled();
  });
});
