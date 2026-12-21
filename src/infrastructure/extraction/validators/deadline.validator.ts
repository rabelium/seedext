import { z } from 'zod';

// A calendar day means the last minute of that day in the meeting's time zone.
export const deadlineValidator = z
  .union([
    z.iso.date().transform((date) => date + 'T23:59'),
    z.iso.datetime({ local: true, precision: -1 }).length(16),
  ])
  .refine((value) => !value.startsWith('0000-'));
