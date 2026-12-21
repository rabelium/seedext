import { Extraction } from '../models';
import type { ExtractionPort, ExtractionRequest } from '../ports';

export class RetryExtractionUseCase {
  constructor(private readonly port: ExtractionPort) {}

  async execute(input: ExtractionRequest): Promise<Extraction | null> {
    const queued = await this.port.retryExtraction(input);
    return queued ? new Extraction('queued', null, []) : null;
  }
}
