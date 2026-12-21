export interface Relationship {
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
  dependency: 'waiting' | 'satisfied' | 'inactive' | 'cancelled' | null;
  reason: string | null;
  canAccept: boolean;
  canDismiss: boolean;
}
