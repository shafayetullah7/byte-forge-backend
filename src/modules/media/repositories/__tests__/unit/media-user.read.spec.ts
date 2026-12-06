import { mediaTable } from '@/_db/drizzle/schema';
import { readUserMedia } from '../../media-user.read';

describe('readUserMedia', () => {
  it('does not query the database for an explicit empty ID list', async () => {
    const select = jest.fn();
    const db = { client: { select } };

    await expect(readUserMedia(db as never, { mediaIds: [] })).resolves.toEqual(
      [],
    );
    expect(select).not.toHaveBeenCalled();
  });

  it('uses the supplied transaction and locks only the media rows', async () => {
    const execute = jest.fn().mockResolvedValue([]);
    const query = {
      from: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      for: jest.fn().mockReturnThis(),
      execute,
    };
    const transaction = { select: jest.fn().mockReturnValue(query) };
    const select = jest.fn();

    await readUserMedia({ client: { select } } as never, {
      userId: 'user',
      mediaIds: ['media'],
      used: false,
      transactionInfo: { transaction: transaction as never, lock: true },
    });

    expect(select).not.toHaveBeenCalled();
    expect(transaction.select).toHaveBeenCalledTimes(1);
    expect(query.orderBy).toHaveBeenCalledTimes(1);
    expect(query.for).toHaveBeenCalledWith('update', {
      of: mediaTable,
    });
    expect(execute).toHaveBeenCalledTimes(1);
  });
});
