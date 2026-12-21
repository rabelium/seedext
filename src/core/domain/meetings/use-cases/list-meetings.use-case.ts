import { Organization, User } from '../../directory';
import { Meeting } from '../models';
import type { MeetingQueries } from '../ports';

export class ListMeetingsUseCase {
  constructor(private readonly queries: MeetingQueries) {}

  async execute(
    organizationId: string,
    userId: string,
  ): Promise<Meeting[] | null> {
    const rows = await this.queries.listMeetings({ organizationId, userId });
    if (rows === null) return null;
    return rows.map((row) => {
      const local = row.organizationId === organizationId;
      const access =
        local && row.ownerId === userId
          ? 'owner'
          : local && row.isParticipant
            ? 'participant'
            : row.isShared
              ? 'shared'
              : null;
      if (!access)
        throw new Error('Meeting has no visible access for this user');
      return new Meeting(
        row.id,
        row.title,
        new Organization(row.organizationId, row.organizationName),
        new User(row.ownerId, row.ownerName, row.organizationId),
        new Date(row.startedAt),
        row.durationMinutes,
        row.actionCount,
        row.decisionCount,
        row.isExtracting,
        access,
      );
    });
  }
}
