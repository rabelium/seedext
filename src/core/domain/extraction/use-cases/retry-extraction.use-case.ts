import type { MeetingRequest } from '../../meetings';
import { Extraction } from '../models';
import type { ExtractionPort } from '../ports';

export class RetryExtractionUseCase {
  constructor(private readonly port: ExtractionPort) {}

  async execute(input: MeetingRequest): Promise<Extraction | null> {
    const queued = await this.port.retryExtraction(input);
    return queued
      ? Extraction.from(await this.port.getExtraction(input))
      : null;
  }
}
