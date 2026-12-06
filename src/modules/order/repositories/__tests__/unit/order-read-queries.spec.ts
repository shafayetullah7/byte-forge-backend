import { OrderRepository } from '../../order.repository';

describe('OrderRepository read-model delegation', () => {
  it('uses the supplied transaction for seller order details', async () => {
    const tx = {};
    const order = { id: 'order' };
    const findMany = jest.fn().mockResolvedValueOnce([order]);
    const getExecutor = jest.fn().mockReturnValue({
      query: { ordersTable: { findMany } },
    });
    const repository = new OrderRepository({ getExecutor } as never);

    await expect(
      repository.getSellerOrderDetail('order', 'shop', tx as never),
    ).resolves.toBe(order);
    expect(getExecutor).toHaveBeenCalledWith(tx);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 1 }),
    );
    const options = findMany.mock.calls[0][0] as { with: unknown };
    expect(options.with).toMatchObject({
      items: true,
      address: true,
      shipment: true,
    });
    findMany.mockResolvedValueOnce([]);
    await expect(
      repository.getSellerOrderDetail('missing', 'shop', tx as never),
    ).resolves.toBeNull();
  });

  it('keeps buyer and admin detail reads on the client', async () => {
    const order = { id: 'order' };
    const group = { id: 'group' };
    const orderFindMany = jest.fn().mockResolvedValue([order]);
    const groupFindMany = jest.fn().mockResolvedValue([group]);
    const getExecutor = jest.fn();
    const repository = new OrderRepository({
      client: {
        query: {
          ordersTable: { findMany: orderFindMany },
          orderGroupsTable: { findMany: groupFindMany },
        },
      },
      getExecutor,
    } as never);

    await expect(repository.getAdminOrderDetail('order')).resolves.toBe(order);
    await expect(
      repository.getBuyerOrderGroupWithDetails('group', 'buyer', 'bn'),
    ).resolves.toBe(group);
    expect(getExecutor).not.toHaveBeenCalled();
    expect(orderFindMany).toHaveBeenCalledTimes(1);
    expect(groupFindMany).toHaveBeenCalledTimes(1);
  });
});
