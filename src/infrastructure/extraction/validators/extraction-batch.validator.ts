import { z } from 'zod';
import { candidateValidator } from './candidate.validator';

// Keep the wire schema within the Structured Outputs subset. The candidate
// validator applies the stricter business limits and normalizes local dates.
const fields = {
  summary: z.string(),
  reviewReason: z.string().nullable(),
  evidence: z.array(z.int()),
  replaces: z.int().nullable(),
};

export const extractionBatchValidator = z.strictObject({
  items: z
    .array(
      z
        .union([
          z.strictObject({
            type: z.enum(['action']),
            ...fields,
            assignees: z.array(z.string()),
            deadline: z.string().nullable(),
          }),
          z.strictObject({ type: z.enum(['decision']), ...fields }),
        ])
        .transform(({ replaces, ...item }) => ({ replaces, item }))
        .pipe(
          z.object({ replaces: fields.replaces, item: candidateValidator }),
        ),
    )
    .max(64),
  withdrawn: z.array(z.int()).max(64),
});

export const extractionSchema = z.toJSONSchema(extractionBatchValidator, {
  io: 'input',
  override: ({ jsonSchema }) => {
    if (jsonSchema.type === 'integer') {
      delete jsonSchema.maximum;
      delete jsonSchema.minimum;
    }
  },
});
delete extractionSchema.$schema;
