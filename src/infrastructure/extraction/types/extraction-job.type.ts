import type { ExtractionRun } from '../../persistence/entities';

export type ExtractionJob = Pick<ExtractionRun, 'meetingId' | 'attempt'>;
