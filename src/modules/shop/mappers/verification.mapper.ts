import type {
  VerificationMedia,
  VerificationStatusResponse,
} from './verification.mapper.types';

export type {
  VerificationMedia,
  VerificationStatusResponse,
} from './verification.mapper.types';

function toVerificationMedia(
  media: VerificationMedia | undefined,
): VerificationMedia | null {
  if (!media) return null;
  return {
    id: media.id,
    url: media.url,
    fileName: media.fileName,
    mimeType: media.mimeType,
    size: media.size,
  };
}

export function mapToVerificationStatusResponse(
  verification: Omit<
    VerificationStatusResponse,
    'tradeLicenseDocument' | 'tinDocument' | 'utilityBillDocument'
  >,
  mediaById: Map<string, VerificationMedia>,
): VerificationStatusResponse {
  return {
    id: verification.id,
    shopId: verification.shopId,
    status: verification.status,
    tradeLicenseNumber: verification.tradeLicenseNumber,
    tinNumber: verification.tinNumber,
    tradeLicenseDocumentId: verification.tradeLicenseDocumentId,
    tinDocumentId: verification.tinDocumentId,
    utilityBillDocumentId: verification.utilityBillDocumentId,
    tradeLicenseDocument: verification.tradeLicenseDocumentId
      ? toVerificationMedia(mediaById.get(verification.tradeLicenseDocumentId))
      : null,
    tinDocument: verification.tinDocumentId
      ? toVerificationMedia(mediaById.get(verification.tinDocumentId))
      : null,
    utilityBillDocument: verification.utilityBillDocumentId
      ? toVerificationMedia(mediaById.get(verification.utilityBillDocumentId))
      : null,
    rejectionReason: verification.rejectionReason,
    verifiedAt: verification.verifiedAt,
    createdAt: verification.createdAt,
    updatedAt: verification.updatedAt,
  };
}
