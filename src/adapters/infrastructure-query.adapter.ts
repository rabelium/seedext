import { Inject, Injectable } from '@nestjs/common';
import { EventBus } from '@rabelium/cqrs';
import type {
  DirectoryQueries,
  HealthQueries,
  MeetingQueries,
  DirectoryEntry,
  MeetingRecord,
  OrganizationQuery,
  TranscriptQuery,
  TranscriptTurnRecord,
  ViewerQuery,
} from '@seedext/domain';
import type { QueryMessage } from './query-message.type';

@Injectable()
export class InfrastructureQueryAdapter
  implements DirectoryQueries, MeetingQueries, HealthQueries
{
  constructor(
    @Inject(EventBus)
    private readonly bus: EventBus<{
      'health.infrastructure.v1': QueryMessage<HealthQueries['checkHealth']>;
      'store.organizations.list.v1': QueryMessage<
        DirectoryQueries['listOrganizations']
      >;
      'store.users.list.v1': QueryMessage<DirectoryQueries['listUsers']>;
      'store.meetings.visible.v1': QueryMessage<MeetingQueries['listMeetings']>;
      'store.meetings.transcript.v1': QueryMessage<
        MeetingQueries['getTranscript']
      >;
    }>,
  ) {}

  checkHealth(): Promise<boolean> {
    return this.bus.execute('health.infrastructure.v1', undefined, {
      timeoutMs: 1400,
    });
  }

  listOrganizations(): Promise<DirectoryEntry[]> {
    return this.bus.execute('store.organizations.list.v1');
  }

  listUsers(input: OrganizationQuery): Promise<DirectoryEntry[]> {
    return this.bus.execute('store.users.list.v1', input);
  }

  listMeetings(input: ViewerQuery): Promise<MeetingRecord[] | null> {
    return this.bus.execute('store.meetings.visible.v1', input);
  }

  getTranscript(
    input: TranscriptQuery,
  ): Promise<TranscriptTurnRecord[] | null> {
    return this.bus.execute('store.meetings.transcript.v1', input);
  }
}
