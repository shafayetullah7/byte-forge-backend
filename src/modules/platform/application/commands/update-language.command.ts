import { Injectable, NotFoundException } from '@nestjs/common';
import type { UpdateLanguageDto } from '../../controllers/dto/update-language.dto';
import { LanguageRepository } from '../../repositories';

@Injectable()
export class UpdateLanguageCommand {
  constructor(private readonly languageRepository: LanguageRepository) {}

  async execute(code: string, dto: UpdateLanguageDto) {
    const updated = await this.languageRepository.update(code, dto);

    if (!updated) {
      throw new NotFoundException(`Language code '${code}' not found`);
    }

    return updated;
  }
}
