import type { ActionWork } from '../../items';

export interface RelationshipRecord {
  id: string;
  kind: 'BLOCKS' | 'RESULTS_FROM' | 'SUPERSEDES' | 'UPDATES';
  source: {
    meetingId: string;
    title: string;
    startedAt: string;
    itemId: string | null;
    type: 'action' | 'decision' | null;
    summary: string;
  };
  target: {
    meetingId: string;
    title: string;
    startedAt: string;
    itemId: string;
    type: 'action' | 'decision';
    summary: string;
  };
  evidenceMeetingId: string;
  evidence: number[];
  reason: string | null;
  sourceStatus: ActionWork['status'] | null;
  targetStatus: ActionWork['status'] | null;
  pending: boolean;
  suggested: boolean;
  owner: boolean;
}
