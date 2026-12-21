import type { ExtractionRecord } from './extraction-record.interface';
import type { ExtractionRequest } from './extraction-request.interface';

export interface ExtractionPort {
  getExtraction(input: ExtractionRequest): Promise<ExtractionRecord | null>;
  retryExtraction(input: ExtractionRequest): Promise<boolean>;
}
