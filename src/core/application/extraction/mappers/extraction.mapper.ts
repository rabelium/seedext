import { extractionValidator } from '../validators';

export const extractionMapper = extractionValidator
  .transform(({ status, provider, items }) => ({
    status,
    simulated: provider?.startsWith('simulated-') ?? false,
    items,
  }))
  .nullable();
