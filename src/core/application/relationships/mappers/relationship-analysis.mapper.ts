import { relationshipAnalysisValidator } from '../validators';

export const relationshipAnalysisMapper = relationshipAnalysisValidator
  .transform(({ paths }) => paths)
  .nullable();
