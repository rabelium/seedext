import { extractionValidator } from '../validators';

export const extractionMapper = extractionValidator
  .transform(({ status, items }) => ({
    status,
    items,
  }))
  .nullable();
