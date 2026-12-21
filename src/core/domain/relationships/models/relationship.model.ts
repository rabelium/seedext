import type { RelationshipRecord } from './relationship-record.interface';

export class Relationship {
  constructor(readonly data: RelationshipRecord) {}

  get dependency(): 'waiting' | 'satisfied' | 'inactive' | 'cancelled' | null {
    if (this.data.kind !== 'BLOCKS') return null;
    if (this.data.sourceStatus === 'cancelled') return 'cancelled';
    if (
      this.data.pending ||
      this.data.suggested ||
      this.data.targetStatus !== 'open'
    )
      return 'inactive';
    return this.data.sourceStatus === 'completed' ? 'satisfied' : 'waiting';
  }

  get reason(): string | null {
    if (this.dependency === 'cancelled')
      return 'The prerequisite was cancelled. Its meeting owner can restore the action or dismiss this dependency.';
    if (this.data.pending)
      return (
        this.data.reason ??
        'Confirm the linked items before applying this relationship.'
      );
    return this.data.suggested ? this.data.reason : null;
  }

  get canDismiss(): boolean {
    return this.data.owner && this.data.suggested;
  }

  get canAccept(): boolean {
    return (
      this.canDismiss && !this.data.pending && this.dependency !== 'cancelled'
    );
  }
}
