import { eq } from 'drizzle-orm';
import { districtsTable, divisionsTable } from '@/_db/drizzle/schema';
import type { DrizzleClient, DrizzleTx } from '@/libs/db/types';

export async function readAddressLocation(
  db: DrizzleClient | DrizzleTx,
  districtId: string,
  divisionId: string,
) {
  const [district, division] = await Promise.all([
    db.query.districtsTable.findFirst({
      where: eq(districtsTable.id, districtId),
      columns: { id: true, divisionId: true },
    }),
    db.query.divisionsTable.findFirst({
      where: eq(divisionsTable.id, divisionId),
      columns: { id: true },
    }),
  ]);
  return { district, division };
}
