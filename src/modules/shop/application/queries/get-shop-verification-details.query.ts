import { readVerificationDetails } from '../../repositories/admin-shop.read';
import { Injectable, NotFoundException } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';

@Injectable()
export class GetShopVerificationDetailsQuery {
  constructor(private readonly db: DrizzleService) {}

  async execute(shopId: string) {
    const { verification, history } = await readVerificationDetails(
      this.db,
      shopId,
    );

    if (!verification) {
      throw new NotFoundException('Shop verification record not found');
    }

    return {
      shopId: verification.shopId,
      status: verification.status,
      submittedAt: verification.createdAt,
      verifiedAt: verification.verifiedAt,

      tradeLicenseDocumentId: verification.tradeLicenseDocumentId,
      tinDocumentId: verification.tinDocumentId,
      utilityBillDocumentId: verification.utilityBillDocumentId,

      tradeLicenseNumber: verification.tradeLicenseNumber,
      tradeLicenseDocument: verification.tradeLicenseMedia
        ? {
            id: verification.tradeLicenseMedia.id,
            url: verification.tradeLicenseMedia.url,
            name: verification.tradeLicenseMedia.fileName || 'Trade License',
          }
        : null,
      tinNumber: verification.tinNumber,
      tinDocument: verification.tinMedia
        ? {
            id: verification.tinMedia.id,
            url: verification.tinMedia.url,
            name: verification.tinMedia.fileName || 'TIN Certificate',
          }
        : null,
      utilityBillDocument: verification.utilityBillMedia
        ? {
            id: verification.utilityBillMedia.id,
            url: verification.utilityBillMedia.url,
            name: verification.utilityBillMedia.fileName || 'Utility Bill',
          }
        : null,

      adminNotes: verification.adminNotes,
      rejectionReason: verification.rejectionReason,

      history: history.map((h) => ({
        id: h.id,
        action: h.action,
        previousStatus: h.previousStatus,
        newStatus: h.newStatus,
        reason: h.reason,
        timestamp: h.createdAt,
      })),
    };
  }
}
