import { z } from 'zod';

export const codexEventValidator = z.discriminatedUnion('type', [
  z.object({ type: z.enum(['thread.started', 'turn.started']) }),
  z.object({
    type: z.enum(['item.started', 'item.updated', 'item.completed']),
    item: z.object({
      type: z.enum(['agent_message', 'reasoning']),
      text: z.string().optional(),
    }),
  }),
  z.object({
    type: z.literal('turn.completed'),
    usage: z
      .object({
        input_tokens: z.int().nonnegative(),
        output_tokens: z.int().nonnegative(),
        cached_input_tokens: z.int().nonnegative().default(0),
        reasoning_output_tokens: z.int().nonnegative().default(0),
      })
      .refine(
        (usage) =>
          usage.cached_input_tokens <= usage.input_tokens &&
          usage.reasoning_output_tokens <= usage.output_tokens,
      )
      .transform((usage) => ({
        inputTokens: usage.input_tokens,
        outputTokens: usage.output_tokens,
        cachedTokens: usage.cached_input_tokens,
        reasoningTokens: usage.reasoning_output_tokens,
      })),
  }),
]);
