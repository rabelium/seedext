import type {
  ExtractionInput,
  ExtractionResult,
  ExtractionUsage,
} from './types';

export abstract class TranscriptExtractor {
  abstract readonly version: string;
  abstract readonly enabled: boolean;
  abstract extract(
    input: ExtractionInput,
    signal: AbortSignal,
    recordUsage: (usage: ExtractionUsage) => Promise<void>,
  ): Promise<ExtractionResult['items']>;
}
