import type { Organization, User } from '../../directory';

export class Meeting {
  constructor(
    readonly id: string,
    readonly title: string,
    readonly organization: Organization,
    readonly owner: User,
    readonly startedAt: Date,
    readonly durationMinutes: number,
    readonly actionCount: number,
    readonly decisionCount: number,
    readonly isExtracting: boolean,
    readonly access: 'owner' | 'participant' | 'shared',
  ) {
    if (owner.organizationId !== organization.id) {
      throw new Error('The owner must belong to the meeting organization');
    }
    if (!Number.isFinite(startedAt.getTime()) || durationMinutes <= 0) {
      throw new Error('Invalid meeting time');
    }
  }
}
