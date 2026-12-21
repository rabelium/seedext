import { extractionValidator } from '../validators';

export const extractionMapper = extractionValidator
  .transform(({ status, relationshipStatus, items, profile }) => ({
    status,
    relationshipStatus,
    items,
    ...(profile ? { profile } : {}),
  }))
  .nullable();
