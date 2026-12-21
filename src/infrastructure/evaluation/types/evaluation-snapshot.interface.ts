import type { ExtractionResult } from '../../extraction';
import type {
  ExtractionAttempt,
  ItemRelation,
} from '../../persistence/entities';

export interface EvaluationSnapshot {
  meetings: {
    id: string;
    turnCount: number;
    items: (ExtractionResult['items'][number] & { id: string })[];
  }[];
  links: Pick<
    ItemRelation,
    | 'detectedIn'
    | 'sourceMeetingId'
    | 'sourceId'
    | 'targetId'
    | 'kind'
    | 'evidence'
    | 'reason'
    | 'proposedStatus'
  >[];
  attempts: Pick<
    ExtractionAttempt,
    | 'provider'
    | 'stage'
    | 'inputTokens'
    | 'outputTokens'
    | 'outcome'
    | 'startedAt'
    | 'updatedAt'
  >[];
}
