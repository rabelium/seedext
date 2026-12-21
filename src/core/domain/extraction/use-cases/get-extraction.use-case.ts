import { Item } from '../../items';
import { Extraction } from '../models';
import type { ExtractionPort, ExtractionRequest } from '../ports';

export class GetExtractionUseCase {
  constructor(private readonly port: ExtractionPort) {}

  async execute(input: ExtractionRequest): Promise<Extraction | null> {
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
