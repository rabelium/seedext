import { relationshipValidator } from '../validators';

export const relationshipsMapper = relationshipValidator
  .transform(({ data, ...review }) => ({ ...data, ...review }))
  .array()
  .nullable();
