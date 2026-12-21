import { relationshipReviewValidator } from '../validators';

export const relationshipReviewMapper = relationshipReviewValidator.transform(
  ({ saved }) => saved,
);
