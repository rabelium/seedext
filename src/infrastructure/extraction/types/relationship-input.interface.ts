import type { Item, Meeting } from '../../persistence/entities';
import type { TranscriptTurnRow } from '../../persistence/types';
import type { ExtractionResult } from './extraction-result.type';

export interface RelationshipInput {
  meeting: Pick<
    Meeting,
    'id' | 'title' | 'startedAt' | 'organizationId' | 'languages'
  >;
  turns: readonly TranscriptTurnRow[];
  items: (Pick<
    Item,
    'id' | 'meetingId' | 'version' | 'type' | 'summary' | 'review'
  > & {
    title: string;
    profile?: ExtractionResult['profile'];
    sharedAudience?: boolean;
    relevance?: number;
    deadline?: Date | null;
    workStatus?: string | null;
    startedAt: Date;
    evidence: number[];
    assignees: string[];
  })[];
}
