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
  evidence: number[];
  reason: string | null;
  canAccept: boolean;
  canDismiss: boolean;
}
