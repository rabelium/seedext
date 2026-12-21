import type { MeetingRequest } from '../../meetings';
import type { ExtractionRecord } from './extraction-record.interface';

export interface ExtractionPort {
  getExtraction(input: MeetingRequest): Promise<ExtractionRecord | null>;
  retryExtraction(input: MeetingRequest): Promise<boolean>;
}
