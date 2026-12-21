import { extractionBatchValidator } from './extraction-batch.validator';
import { meetingProfileValidator } from './meeting-profile.validator';

export const meetingOutcomesValidator = extractionBatchValidator.extend({
  profile: meetingProfileValidator,
});
