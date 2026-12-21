import { Inject, Injectable } from '@nestjs/common';
import { EventBus } from '@rabelium/cqrs';
import type {
  ItemPort,
  ItemRequest,
  ItemRecord,
  ItemChange,
  ItemFields,
  ShareRequest,
  ExtractionRecord,
  ExtractionPort,
  ExtractionRequest,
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
import type { RequestMessage } from './request-message.type';

@Injectable()
export class InfrastructureAdapter
  implements
    ItemPort,
    ExtractionPort,
    DirectoryQueries,
    MeetingQueries,
    HealthQueries
{
  constructor(
    @Inject(EventBus)
    private readonly bus: EventBus<{
      'store.items.shared.v1': RequestMessage<ItemPort['listSharedItems']>;
      'store.items.get.v1': RequestMessage<ItemPort['getItem']>;
      'store.items.correct.v1': RequestMessage<ItemPort['correctItem']>;
      'store.items.share.v1': RequestMessage<ItemPort['shareItem']>;
      'store.extraction.get.v1': RequestMessage<
        ExtractionPort['getExtraction']
      >;
      'store.extraction.retry.v1': RequestMessage<
        ExtractionPort['retryExtraction']
      >;
      'health.infrastructure.v1': RequestMessage<HealthQueries['checkHealth']>;
      'store.organizations.list.v1': RequestMessage<
        DirectoryQueries['listOrganizations']
      >;
      'store.users.list.v1': RequestMessage<DirectoryQueries['listUsers']>;
      'store.meetings.visible.v1': RequestMessage<
        MeetingQueries['listMeetings']
      >;
      'store.meetings.transcript.v1': RequestMessage<
        MeetingQueries['getTranscript']
      >;
    }>,
  ) {}

  listSharedItems(input: ViewerQuery): Promise<ItemRecord[]> {
    return this.bus.execute('store.items.shared.v1', input);
  }

  getItem(input: ItemRequest): Promise<ItemRecord | null> {
    return this.bus.execute('store.items.get.v1', input);
  }

  correctItem(
    input: ItemRequest & { version: number; fields: ItemFields },
  ): Promise<ItemChange['status']> {
    return this.bus.execute('store.items.correct.v1', input);
  }

  shareItem(input: ShareRequest): Promise<ItemChange['status']> {
    return this.bus.execute('store.items.share.v1', input);
  }

  getExtraction(input: ExtractionRequest): Promise<ExtractionRecord | null> {
    return this.bus.execute('store.extraction.get.v1', input);
  }

  retryExtraction(input: ExtractionRequest): Promise<boolean> {
    return this.bus.execute('store.extraction.retry.v1', input);
  }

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
