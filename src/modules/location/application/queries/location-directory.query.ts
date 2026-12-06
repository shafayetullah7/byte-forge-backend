import { Injectable } from '@nestjs/common';
import { LocationRepository } from '../../repositories/location.repository';

@Injectable()
export class LocationDirectoryQuery {
  constructor(private readonly locationRepository: LocationRepository) {}

  listDistrictsWithDivisions() {
    return this.locationRepository.findAllDistrictsWithDivisions();
  }
}
