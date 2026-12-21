import type { RelationshipRecord } from './relationship-record.interface';

export class Relationship {
  constructor(readonly data: RelationshipRecord) {}

  get reason(): string | null {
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
    return this.canDismiss && !this.data.pending;
  }
}
