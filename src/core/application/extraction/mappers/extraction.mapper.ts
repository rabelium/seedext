import { extractionValidator } from '../validators';

export const extractionMapper = extractionValidator
  .transform(({ status, relationshipStatus, items }) => ({
    status,
    relationshipStatus,
    items,
  }))
  .nullable();
