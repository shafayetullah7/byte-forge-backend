import type { DrizzleClient, DrizzleTx } from '@/libs/db/types';
import { readAddressLocation } from '../../repositories/address-location.read';

export function findAddressLocation(
  db: DrizzleClient | DrizzleTx,
  districtId: string,
  divisionId: string,
) {
  return readAddressLocation(db, districtId, divisionId);
}
