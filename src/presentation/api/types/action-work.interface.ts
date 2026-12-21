export interface ActionWork {
  status: 'open' | 'completed' | 'cancelled';
  changedAt: string | null;
  canComplete: boolean;
  canCancel: boolean;
  blockers: { id: string; version: number; summary: string }[];
  proposal: { status: 'completed' | 'cancelled'; summary: string } | null;
}
