import type { ActionWork } from '../../persistence';
import type { RelationshipRow } from './relationship-row.interface';

export interface GraphSnapshot {
  version: number;
  meetings: { id: string; organizationId: string }[];
  items: {
    id: string;
    meetingId: string;
    label: 'Action' | 'Decision';
    version: number;
    status: ActionWork['status'] | null;
    evidence: number[];
  }[];
  links: {
    id: string;
    kind: RelationshipRow['kind'] | 'SUGGESTS';
    sourceId: string | null;
    meetingId: string;
    targetId: string;
    evidenceMeetingId: string;
    evidence: number[];
  }[];
}
