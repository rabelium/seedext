import { z } from 'zod';

export const openaiResponseValidator = z.object({
  status: z.string(),
  output: z.array(
    z.object({
      type: z.string(),
      role: z.string().optional(),
      content: z
        .array(z.object({ type: z.string(), text: z.string().optional() }))
        .optional(),
    }),
  ),
  usage: z
    .object({
      input_tokens: z.int().nonnegative(),
      output_tokens: z.int().nonnegative(),
      input_tokens_details: z
        .object({ cached_tokens: z.int().nonnegative() })
        .optional(),
      output_tokens_details: z
        .object({ reasoning_tokens: z.int().nonnegative() })
        .optional(),
    })
    .transform((usage) => ({
      inputTokens: usage.input_tokens,
      outputTokens: usage.output_tokens,
      cachedTokens: usage.input_tokens_details?.cached_tokens ?? 0,
      reasoningTokens: usage.output_tokens_details?.reasoning_tokens ?? 0,
    }))
    .refine(
      (usage) =>
        usage.cachedTokens <= usage.inputTokens &&
        usage.reasoningTokens <= usage.outputTokens,
    ),
});
