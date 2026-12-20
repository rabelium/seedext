import { z } from 'zod';
import { transcriptTurnValidator } from './transcript-turn.validator';

export const transcriptValidator = z.object({
  meeting_id: z.string(),
  turns: z.array(transcriptTurnValidator),
});
