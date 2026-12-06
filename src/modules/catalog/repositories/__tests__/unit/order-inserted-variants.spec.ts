import { orderInsertedVariants } from '../../order-inserted-variants';

describe('orderInsertedVariants', () => {
  it('restores payload order without modifying the returned rows', () => {
    const rows = [
      { id: 'second', displayOrder: 1 },
      { id: 'first', displayOrder: 0 },
    ];

    expect(orderInsertedVariants(rows, 2).map((row) => row.id)).toEqual([
      'first',
      'second',
    ]);
    expect(rows[0].id).toBe('second');
  });

  it('rejects missing rows', () => {
    expect(() => orderInsertedVariants([{ displayOrder: 0 }], 2)).toThrow(
      'Unexpected variant rows returned from insert',
    );
  });

  it('rejects duplicate display orders', () => {
    expect(() =>
      orderInsertedVariants([{ displayOrder: 0 }, { displayOrder: 0 }], 2),
    ).toThrow('Unexpected variant rows returned from insert');
  });
});
