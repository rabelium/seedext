import { z } from 'zod';
import { transcriptTurnValidator } from './transcript-turn.validator.js';

export const transcriptValidator = z.object({
  meeting_id: z.string(),
  turns: z.array(transcriptTurnValidator),
});
