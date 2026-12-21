import { Item } from '../../items';
import type { MeetingRequest } from '../../meetings';
import { Extraction } from '../models';
import type { ExtractionPort } from '../ports';

export class GetExtractionUseCase {
  constructor(private readonly port: ExtractionPort) {}

  async execute(input: MeetingRequest): Promise<Extraction | null> {
    const row = await this.port.getExtraction(input);
    return row
      ? new Extraction(
          row.status,
          row.provider,
          row.items.map((item) => new Item(item)),
        )
      : null;
  }
}
