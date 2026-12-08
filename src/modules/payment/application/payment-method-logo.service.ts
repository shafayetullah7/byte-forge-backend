import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MediaReferenceService } from '@/modules/media/application/media-reference.service';
import type { DrizzleTx } from '@/libs/db/types';

@Injectable()
export class PaymentMethodLogoService {
  constructor(private readonly mediaReference: MediaReferenceService) {}

  async validateLogoId(
    logoId: string,
    adminId: string,
    tx: DrizzleTx,
  ): Promise<void> {
    const existence = await this.mediaReference.checkMediaExistence(
      [logoId],
      tx,
    );

    if (!existence.valid) {
      throw new NotFoundException(
        `Logo media '${existence.invalidIds.join(', ')}' not found`,
      );
    }

    const isOwner = await this.mediaReference.verifyAdminMediaOwnership(
      [logoId],
      adminId,
      tx,
    );

    if (!isOwner) {
      throw new ForbiddenException('Logo media must be uploaded by an admin');
    }

    if (!(await this.mediaReference.isLockedAdminImageReference(logoId, tx))) {
      throw new BadRequestException('Logo must be an admin-uploaded image');
    }
  }

  async applyLogoChange(
    oldLogoId: string | null | undefined,
    newLogoId: string | null | undefined,
    adminId: string,
    tx: DrizzleTx,
  ): Promise<string | null | undefined> {
    if (newLogoId === undefined) {
      return undefined;
    }

    if (newLogoId === null) {
      if (oldLogoId) {
        await this.mediaReference.decrementMediaUsage([oldLogoId], tx);
      }
      return null;
    }

    if (newLogoId === oldLogoId) {
      return undefined;
    }

    await this.validateLogoId(newLogoId, adminId, tx);

    if (oldLogoId) {
      await this.mediaReference.decrementMediaUsage([oldLogoId], tx);
    }

    await this.mediaReference.incrementMediaUsage([newLogoId], tx);
    return newLogoId;
  }
}
