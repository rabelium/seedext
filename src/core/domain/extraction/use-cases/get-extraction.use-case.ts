import type { MeetingRequest } from '../../meetings';
import { Extraction } from '../models';
import type { ExtractionPort } from '../ports';

export class GetExtractionUseCase {
  constructor(private readonly port: ExtractionPort) {}

  async execute(input: MeetingRequest): Promise<Extraction | null> {
    return Extraction.from(await this.port.getExtraction(input));
  }
}
