import { meetingOutcomesValidator } from './meeting-outcomes.validator';
import { relationshipBatchValidator } from './relationship-batch.validator';

export const meetingAnalysisValidator = meetingOutcomesValidator.extend(
  relationshipBatchValidator.shape,
);
