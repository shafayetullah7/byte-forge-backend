import { Module } from '@nestjs/common';
import { DrizzleModule } from '@/_db/drizzle/drizzle.module';
import {
  GetDistrictQuery,
  GetDivisionQuery,
  ListDistrictsQuery,
  ListDivisionsQuery,
} from './application/queries';
import { LocationDirectoryQuery } from './application/queries/location-directory.query';
import { PublicLocationController } from './controllers';
import { LocationRepository } from './repositories';

@Module({
  imports: [DrizzleModule],
  controllers: [PublicLocationController],
  providers: [
    LocationRepository,
    LocationDirectoryQuery,
    ListDivisionsQuery,
    GetDivisionQuery,
    ListDistrictsQuery,
    GetDistrictQuery,
  ],
  exports: [LocationDirectoryQuery],
})
export class LocationModule {}
