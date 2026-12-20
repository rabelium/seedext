import { z } from 'zod';
import { transcriptTurnValidator } from './transcript-turn.validator';

export const transcriptValidator = z.object({
  meetingId: z.string().min(1),
  turns: z.array(transcriptTurnValidator),
});
