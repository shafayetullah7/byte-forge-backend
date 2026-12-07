import { sql } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { publicShopProductOrder } from '../../public-shop-products.read';

describe('public shop product ordering', () => {
  const dialect = new PgDialect();
  const rating = sql`average_rating`;
  const reviews = sql`review_count`;

  it('orders rating and popularity before pagination with stable tie-breaks', () => {
    const ratingOrder = publicShopProductOrder('rating', rating, reviews).map(
      (value) => dialect.sqlToQuery(value).sql,
    );
    const popularOrder = publicShopProductOrder('popular', rating, reviews).map(
      (value) => dialect.sqlToQuery(value).sql,
    );

    expect(ratingOrder.slice(0, 2)).toEqual([
      'average_rating desc',
      'review_count desc',
    ]);
    expect(popularOrder[0]).toBe('review_count desc');
    expect(ratingOrder.slice(-2)).toEqual(popularOrder.slice(-2));
    expect(ratingOrder.at(-1)).toContain('"id" asc');
  });

  it('preserves price directions and newest ordering', () => {
    const render = (value: Parameters<typeof publicShopProductOrder>[0]) =>
      publicShopProductOrder(value, rating, reviews).map(
        (entry) => dialect.sqlToQuery(entry).sql,
      );
    expect(render('price_asc')[0]).toContain('"price" asc');
    expect(render('price_desc')[0]).toContain('"price" desc');
    expect(render('newest')[0]).toContain('"created_at" desc');
  });
});
