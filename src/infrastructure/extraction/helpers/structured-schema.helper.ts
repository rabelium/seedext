import type { z } from 'zod';

export class StructuredSchemaHelper {
  static build(validator: z.ZodType): object {
    const schema = validator.toJSONSchema({
      io: 'input',
      override: ({ jsonSchema }) => {
        if (jsonSchema.type === 'integer') {
          delete jsonSchema.maximum;
          delete jsonSchema.minimum;
        }
      },
    });
    delete schema.$schema;
    return schema;
  }
}
