import type { ExtractionInput, ExtractionResult } from './types';

export abstract class TranscriptExtractor {
  abstract readonly version: string;
  abstract extract(
    input: ExtractionInput,
    signal: AbortSignal,
  ): Promise<ExtractionResult>;
}
