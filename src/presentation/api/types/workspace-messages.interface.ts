import type { Message } from '@rabelium/cqrs';
import type { Item } from './item.interface';
import type { ItemChange } from './item-change.type';
import type { ItemRequest } from './item-request.interface';
import type { Extraction } from './extraction.interface';
import type { DirectoryEntry } from './directory-entry.interface';
import type { MeetingRequest } from './meeting-request.interface';
import type { MeetingSummary } from './meeting-summary.interface';
import type { ShareRequest } from './share-request.interface';
import type { TranscriptTurn } from './transcript-turn.interface';
import type { AnalysisPath } from './analysis-path.interface';
import type { Relationship } from './relationship.interface';
import type { ReviewRequest } from './review-request.interface';

export interface WorkspaceMessages {
  'relationships.analyze.v1': Message<
    MeetingRequest & { itemId: string },
    AnalysisPath[] | null
  >;
  'relationships.list.v1': Message<MeetingRequest, Relationship[] | null>;
  'relationships.review.v1': Message<ReviewRequest, boolean>;
  'items.shared.v1': Message<Omit<ItemRequest, 'itemId'>, Item[]>;
  'items.get.v1': Message<ItemRequest, Item | null>;
  'items.status.v1': Message<
    { target: ItemRequest; change: unknown },
    ItemChange
  >;
  'items.correct.v1': Message<
    { target: ItemRequest; patch: unknown },
    ItemChange
  >;
  'items.share.v1': Message<ShareRequest, ItemChange>;
  'extraction.get.v1': Message<MeetingRequest, Extraction | null>;
  'extraction.retry.v1': Message<MeetingRequest, Extraction | null>;
  'directory.organizations.v1': Message<void, DirectoryEntry[]>;
  'directory.users.v1': Message<{ organizationId: string }, DirectoryEntry[]>;
  'meetings.visible.v1': Message<
    { organizationId: string; userId: string },
    MeetingSummary[] | null
  >;
  'meetings.transcript.v1': Message<MeetingRequest, TranscriptTurn[] | null>;
}
