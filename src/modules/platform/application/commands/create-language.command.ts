import { BadRequestException, Injectable } from '@nestjs/common';
import type { CreateLanguageDto } from '../../controllers/dto/create-language.dto';
import { LanguageRepository } from '../../repositories';

@Injectable()
export class CreateLanguageCommand {
  constructor(private readonly languageRepository: LanguageRepository) {}

  async execute(dto: CreateLanguageDto) {
    const created = await this.languageRepository.create(dto);

    if (!created) {
      throw new BadRequestException(
        `Language code '${dto.code}' already exists`,
      );
    }

    return created;
  }
}
