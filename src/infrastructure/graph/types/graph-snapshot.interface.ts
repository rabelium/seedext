import type { RelationshipRow } from './relationship-row.interface';

export interface GraphSnapshot {
  version: number;
  meetings: { id: string; organizationId: string }[];
  items: {
    id: string;
    meetingId: string;
    version: number;
    evidence: number[];
  }[];
  links: {
    id: string;
    kind: RelationshipRow['kind'] | 'SUGGESTS';
    sourceId: string | null;
    meetingId: string;
    targetId: string;
    evidence: number[];
  }[];
}
