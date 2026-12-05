import type { DrizzleClient } from '@/libs/db/types';
import { validateAddressLocation } from '../../validate-address-location';

describe('validateAddressLocation', () => {
  const district = { id: 'district', divisionId: 'division' };
  const division = { id: 'division' };

  function executor(
    districtRow: typeof district | undefined,
    divisionRow: typeof division | undefined,
  ) {
    const findDistrict = jest.fn().mockResolvedValue(districtRow);
    const findDivision = jest.fn().mockResolvedValue(divisionRow);
    const db = {
      query: {
        districtsTable: { findFirst: findDistrict },
        divisionsTable: { findFirst: findDivision },
      },
    } as unknown as DrizzleClient;
    return { db, findDistrict, findDivision };
  }

  it('accepts a district belonging to the selected division', async () => {
    const { db, findDistrict, findDivision } = executor(district, division);

    await expect(
      validateAddressLocation(db, district.id, division.id),
    ).resolves.toBeUndefined();
    expect(findDistrict).toHaveBeenCalledTimes(1);
    expect(findDivision).toHaveBeenCalledTimes(1);
  });

  it('rejects a missing district', async () => {
    const { db } = executor(undefined, division);

    await expect(
      validateAddressLocation(db, district.id, division.id),
    ).rejects.toMatchObject({
      message: 'Invalid district',
      statusCode: 400,
    });
  });

  it('rejects a missing division', async () => {
    const { db } = executor(district, undefined);

    await expect(
      validateAddressLocation(db, district.id, division.id),
    ).rejects.toMatchObject({
      message: 'Invalid division',
      statusCode: 400,
    });
  });

  it('rejects a district belonging to a different division', async () => {
    const { db } = executor(district, { id: 'other-division' });

    await expect(
      validateAddressLocation(db, district.id, 'other-division'),
    ).rejects.toMatchObject({
      message: 'Invalid location',
      statusCode: 400,
    });
  });
});
