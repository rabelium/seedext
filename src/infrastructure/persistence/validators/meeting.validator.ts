import { z } from 'zod';
import { externalParticipantValidator } from './external-participant.validator.js';

export const meetingValidator = z
  .object({
    id: z.string().regex(/^[\w-]+$/),
    organization_id: z.string(),
    owner_id: z.string(),
    title: z.string(),
    started_at: z.iso.datetime({ offset: true }),
    duration_minutes: z.number().int().positive(),
    language: z.string(),
    source: z.enum(['assistant', 'import']),
    external_participants: z.array(externalParticipantValidator),
    participant_ids: z.array(z.string()),
    shared_with: z.array(z.string()),
    transcript: z.string(),
  })
  .refine(
    (meeting) => meeting.transcript === `transcripts/${meeting.id}.json`,
    {
      path: ['transcript'],
      message: 'Transcript path must match the meeting ID',
    },
  );
