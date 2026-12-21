import { Inject, Injectable } from '@nestjs/common';
import { EventBus } from '@rabelium/cqrs';
import type {
  RelationshipPort,
  RelationshipRecord,
  ReviewRequest,
  ItemPort,
  ActionStatusRequest,
  ItemRequest,
  ItemRecord,
  ItemChange,
  ItemFields,
  ShareRequest,
  ExtractionRecord,
  ExtractionPort,
  DirectoryQueries,
  HealthQueries,
  MeetingQueries,
  DirectoryEntry,
  MeetingRecord,
  MeetingRequest,
  OrganizationQuery,
  TranscriptTurnRecord,
  ViewerQuery,
} from '@seedext/domain';
import type { RequestMessage } from './request-message.type';

@Injectable()
export class InfrastructureAdapter
  implements
    RelationshipPort,
    ItemPort,
    ExtractionPort,
    DirectoryQueries,
    MeetingQueries,
    HealthQueries
{
  constructor(
    @Inject(EventBus)
    private readonly bus: EventBus<{
      'store.relationships.traverse.v1': RequestMessage<
        RelationshipPort['traverseRelationships']
      >;
      'store.relationships.list.v1': RequestMessage<
        RelationshipPort['listRelationships']
      >;
      'store.relationships.review.v1': RequestMessage<
        RelationshipPort['reviewRelationship']
      >;
      'store.items.shared.v1': RequestMessage<ItemPort['listSharedItems']>;
      'store.items.get.v1': RequestMessage<ItemPort['getItem']>;
      'store.items.status.v1': RequestMessage<ItemPort['changeActionStatus']>;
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

  traverseRelationships(
    input: MeetingRequest & { itemId: string },
  ): Promise<RelationshipRecord[] | null> {
    return this.bus.execute('store.relationships.traverse.v1', input);
  }

  listRelationships(
    input: MeetingRequest & { relationId?: string },
  ): Promise<RelationshipRecord[] | null> {
    return this.bus.execute('store.relationships.list.v1', input);
  }

  reviewRelationship(input: ReviewRequest): Promise<boolean> {
    return this.bus.execute('store.relationships.review.v1', input);
  }

  listSharedItems(input: ViewerQuery): Promise<ItemRecord[]> {
    return this.bus.execute('store.items.shared.v1', input);
  }

  getItem(input: ItemRequest): Promise<ItemRecord | null> {
    return this.bus.execute('store.items.get.v1', input);
  }

  changeActionStatus(
    input: ActionStatusRequest,
  ): Promise<ItemChange['status']> {
    return this.bus.execute('store.items.status.v1', input);
  }

  correctItem(
    input: ItemRequest & { version: number; fields: ItemFields },
  ): Promise<ItemChange['status']> {
    return this.bus.execute('store.items.correct.v1', input);
  }

  shareItem(input: ShareRequest): Promise<ItemChange['status']> {
    return this.bus.execute('store.items.share.v1', input);
  }

  getExtraction(input: MeetingRequest): Promise<ExtractionRecord | null> {
    return this.bus.execute('store.extraction.get.v1', input);
  }

  retryExtraction(input: MeetingRequest): Promise<boolean> {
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

  getTranscript(input: MeetingRequest): Promise<TranscriptTurnRecord[] | null> {
    return this.bus.execute('store.meetings.transcript.v1', input);
  }
}
