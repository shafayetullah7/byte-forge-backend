import { findAddressLocation } from '@/modules/location/application/queries/address-location.query';
import type { DrizzleClient, DrizzleTx } from '@/libs/db/types';
import { CustomException } from '@/libs/exceptions/custom.exception';

export async function validateAddressLocation(
  db: DrizzleClient | DrizzleTx,
  districtId: string,
  divisionId: string,
): Promise<void> {
  const { district, division } = await findAddressLocation(
    db,
    districtId,
    divisionId,
  );

  if (!district) {
    throw CustomException.badRequest({
      message: 'Invalid district',
      details: `District with ID "${districtId}" does not exist`,
    });
  }

  if (!division) {
    throw CustomException.badRequest({
      message: 'Invalid division',
      details: `Division with ID "${divisionId}" does not exist`,
    });
  }

  if (district.divisionId !== division.id) {
    throw CustomException.badRequest({
      message: 'Invalid location',
      details: 'The selected district does not belong to the selected division',
    });
  }
}
