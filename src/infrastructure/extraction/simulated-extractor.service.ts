import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { extractionConfig } from '../configuration';
import type { ExtractionInput, ExtractionResult } from './types';
import { TranscriptExtractor } from './transcript-extractor.port';

@Injectable()
export class SimulatedExtractorService extends TranscriptExtractor {
  readonly version = 'simulated-v2';
  private fixtures?: Record<
    string,
    { startedAt: string; fingerprint: string; items: ExtractionResult['items'] }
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

    // Only replay the reviewed response for the same start time and ordered transcript.
    if (!this.fixtures) {
      const file = new URL('extractions.v2.json', this.config.fixtures);
      this.fixtures = JSON.parse(await readFile(file, 'utf8'));
    }
    const fixture = this.fixtures?.[input.meetingId];
    if (
      fixture?.fingerprint !== input.fingerprint ||
      Date.parse(fixture.startedAt) !== Date.parse(input.startedAt)
    ) {
      throw new Error('Unsupported simulated transcript');
    }
    return { items: fixture.items, inputTokens: 0, outputTokens: 0 };
  }
}
