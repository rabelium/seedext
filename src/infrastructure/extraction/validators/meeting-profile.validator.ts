import { z } from 'zod';

const text = z
  .string()
  .trim()
  .min(1)
  .refine((value) => !value.includes('\0') && !/\p{Surrogate}/u.test(value));
const term = text.max(100);

export const meetingProfileValidator = z.strictObject({
  overview: text.max(500),
  topics: z.array(term).max(5),
  entities: z.array(term).max(8),
});
