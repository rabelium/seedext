import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { extractionConfig } from '../configuration';
import type { ExtractionInput, ExtractionResult } from './types';
import { TranscriptExtractor } from './transcript-extractor.port';

@Injectable()
export class SimulatedExtractorService extends TranscriptExtractor {
  readonly version = 'simulated-v1';
  private fixtures?: Record<
    string,
    { fingerprint: string; items: ExtractionResult['items'] }
  >;

  constructor(
    @Inject(extractionConfig.KEY)
    private readonly config: ConfigType<typeof extractionConfig>,
  ) {
    super();
  }

  async extract(
    input: ExtractionInput,
    signal: AbortSignal,
  ): Promise<ExtractionResult> {
    await delay(1500, undefined, { signal });
    if (input.attempt === 1 && this.config.failOnce === input.meetingId) {
      throw new Error('Simulated first attempt failure');
    }

    // Only replay the reviewed response for the exact, ordered transcript.
    if (!this.fixtures) {
      const file = new URL('../../fixtures/extractions.json', import.meta.url);
      this.fixtures = JSON.parse(await readFile(file, 'utf8'));
    }
    const fixture = this.fixtures?.[input.meetingId];
    if (fixture?.fingerprint !== input.fingerprint) {
      throw new Error('Unsupported simulated transcript');
    }
    return { items: fixture.items, inputTokens: 0, outputTokens: 0 };
  }
}
