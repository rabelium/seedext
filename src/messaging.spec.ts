import { Test } from '@nestjs/testing';
import { CqrsModule, EventBus } from '@rabelium/cqrs';
import type { WorkspaceMessages } from '@seedext/api';
import {
  ApplicationModule,
  type RelationshipsHandler,
  type ItemsHandler,
  type ExtractionHandler,
  type DirectoryHandler,
  type MeetingsHandler,
} from '@seedext/application';
import {
  DomainModule,
  Extraction,
  type ExtractionRecord,
  Item,
  GetExtractionUseCase,
  GetTranscriptUseCase,
  type RelationshipPort,
  type ItemPort,
  type ExtractionPort,
  type DirectoryQueries,
  type MeetingQueries,
  ListMeetingsUseCase,
  ListOrganizationsUseCase,
  ListUsersUseCase,
  Meeting,
  Organization,
  Transcript,
  TranscriptTurn,
  User,
} from '@seedext/domain';
import type {
  RelationshipHandler,
  ItemHandler,
  ExtractionCommandHandler,
  WorkspaceQueryHandler,
} from '@seedext/infrastructure';
import { InfrastructureAdapter, type RequestMessage } from './adapters';

it('keeps API messages aligned with the application handlers’ inputs and mapped responses', () => {
  expectTypeOf<WorkspaceMessages>().toEqualTypeOf<{
    'relationships.analyze.v1': RequestMessage<RelationshipsHandler['analyze']>;
    'relationships.list.v1': RequestMessage<RelationshipsHandler['list']>;
    'relationships.review.v1': RequestMessage<RelationshipsHandler['review']>;
    'items.shared.v1': RequestMessage<ItemsHandler['shared']>;
    'items.get.v1': RequestMessage<ItemsHandler['get']>;
    'items.status.v1': RequestMessage<ItemsHandler['status']>;
    'items.correct.v1': RequestMessage<ItemsHandler['correct']>;
    'items.share.v1': RequestMessage<ItemsHandler['share']>;
    'extraction.get.v1': RequestMessage<ExtractionHandler['get']>;
    'extraction.retry.v1': RequestMessage<ExtractionHandler['retry']>;
    'directory.organizations.v1': RequestMessage<
      DirectoryHandler['organizations']
    >;
    'directory.users.v1': RequestMessage<DirectoryHandler['users']>;
    'meetings.visible.v1': RequestMessage<MeetingsHandler['meetings']>;
    'meetings.transcript.v1': RequestMessage<MeetingsHandler['transcript']>;
  }>();
});

it('keeps domain ports aligned with persistence handlers', () => {
  expectTypeOf<{
    traverseRelationships: RelationshipHandler['traverse'];
    listRelationships: RelationshipHandler['list'];
    reviewRelationship: RelationshipHandler['review'];
    listSharedItems: ItemHandler['shared'];
    getItem: ItemHandler['get'];
    changeActionStatus: ItemHandler['status'];
    correctItem: ItemHandler['correct'];
    shareItem: ItemHandler['share'];
    getExtraction: WorkspaceQueryHandler['extraction'];
    retryExtraction: ExtractionCommandHandler['retryExtraction'];
    listOrganizations: WorkspaceQueryHandler['organizations'];
    listUsers: WorkspaceQueryHandler['users'];
    listMeetings: WorkspaceQueryHandler['meetings'];
    getTranscript: WorkspaceQueryHandler['transcript'];
  }>().toExtend<
    RelationshipPort &
      ItemPort &
      ExtractionPort &
      DirectoryQueries &
      MeetingQueries
  >();
});

const viewer = { organizationId: 'org-a', userId: 'viewer' };
const meeting = {
  id: 'm-010',
  title: 'Point juridique',
  organizationId: 'org-b',
  organizationName: 'Organization B',
  ownerId: 'owner',
  ownerName: 'Owner',
  startedAt: '2026-10-19T09:00:00.000Z',
  durationMinutes: 4,
  actionCount: 12,
  decisionCount: 0,
  isExtracting: false,
  isParticipant: false,
  isShared: true,
};
const turn = {
  position: 1,
  speaker: 'Owner',
  startMs: 0,
  endMs: 1000,
  text: 'Bonjour',
};

const app = await Test.createTestingModule({
  imports: [
    CqrsModule.forRoot(),
    ApplicationModule.register(DomainModule.register(InfrastructureAdapter)),
  ],
}).compile();
const bus = app.get(EventBus);
const getExtraction = vi.fn<() => Promise<ExtractionRecord | null>>();
const retryExtraction = vi.fn<() => Promise<boolean>>();
const checkHealth = vi.fn(() => true);
const listMeetings = vi.fn(() => [meeting]);
const getTranscript = vi.fn<() => (typeof turn)[] | null>(() => [turn]);

beforeAll(async () => {
  bus.handle('store.extraction.get.v1', getExtraction);
  bus.handle('store.extraction.retry.v1', retryExtraction);
  bus.handle('health.infrastructure.v1', checkHealth);
  bus.handle('store.organizations.list.v1', () => [
    { id: 'org-a', name: 'Organization A' },
  ]);
  bus.handle('store.users.list.v1', () => [{ id: 'viewer', name: 'Viewer' }]);
  bus.handle('store.meetings.visible.v1', listMeetings);
  bus.handle('store.meetings.transcript.v1', getTranscript);
  await app.init();
});

afterAll(async () => {
  await app.close();
  await expect(bus.execute('health.application.v1')).rejects.toMatchObject({
    code: 'NOT_READY',
  });
});

it('propagates infrastructure readiness through the application and domain', async () => {
  await expect(bus.execute('health.application.v1')).resolves.toBe(true);
  checkHealth.mockReturnValueOnce(false);
  await expect(bus.execute('health.application.v1')).resolves.toBe(false);
});

it('returns domain objects while keeping the directory response flat', async () => {
  const [organization] = await app.get(ListOrganizationsUseCase).execute();
  expect(organization).toBeInstanceOf(Organization);
  const [user] = await app.get(ListUsersUseCase).execute(organization.id);
  expect(user).toBeInstanceOf(User);
  expect(user.organizationId).toBe(organization.id);
  await expect(
    bus.execute('directory.users.v1', { organizationId: organization.id }),
  ).resolves.toStrictEqual([{ id: 'viewer', name: 'Viewer' }]);
});

it('resolves cross-organization sharing in the domain and returns only public meeting fields', async () => {
  const meetings = await app
    .get(ListMeetingsUseCase)
    .execute(viewer.organizationId, viewer.userId);
  expect(meetings?.[0]).toBeInstanceOf(Meeting);
  expect(meetings?.[0].organization).toBeInstanceOf(Organization);
  expect(meetings?.[0].owner).toBeInstanceOf(User);
  expect(meetings?.[0].startedAt).toBeInstanceOf(Date);
  expect(meetings?.[0].access).toBe('shared');
  await expect(
    bus.execute('meetings.visible.v1', viewer),
  ).resolves.toStrictEqual([
    {
      id: meeting.id,
      title: meeting.title,
      organizationName: meeting.organizationName,
      ownerName: meeting.ownerName,
      startedAt: meeting.startedAt,
      durationMinutes: meeting.durationMinutes,
      actionCount: meeting.actionCount,
      decisionCount: meeting.decisionCount,
      isExtracting: meeting.isExtracting,
      access: 'shared',
    },
  ]);
  expect(listMeetings).toHaveBeenLastCalledWith(viewer);
});

it('rejects a foreign meeting without an explicit share even if marked as a participant', async () => {
  listMeetings.mockReturnValueOnce([
    { ...meeting, isParticipant: true, isShared: false },
  ]);
  await expect(
    app.get(ListMeetingsUseCase).execute(viewer.organizationId, viewer.userId),
  ).rejects.toThrow('no visible access');
});

it('returns a transcript with domain turns and preserves the difference between empty and inaccessible', async () => {
  const transcript = await app
    .get(GetTranscriptUseCase)
    .execute(viewer.organizationId, viewer.userId, meeting.id);
  expect(transcript).toBeInstanceOf(Transcript);
  expect(transcript?.turns[0]).toBeInstanceOf(TranscriptTurn);
  const input = { ...viewer, meetingId: meeting.id };
  expect(getTranscript).toHaveBeenLastCalledWith(input);
  await expect(
    bus.execute('meetings.transcript.v1', input),
  ).resolves.toStrictEqual([turn]);
  getTranscript.mockReturnValueOnce([]).mockReturnValueOnce(null);
  await expect(
    bus.execute('meetings.transcript.v1', input),
  ).resolves.toStrictEqual([]);
  await expect(
    bus.execute('meetings.transcript.v1', input),
  ).resolves.toBeNull();
});

it('distinguishes an empty extraction from a denied read', async () => {
  const input = { ...viewer, meetingId: meeting.id };
  getExtraction.mockResolvedValue({
    status: 'completed',
    relationshipStatus: 'completed',
    items: [],
  });
  const result = await app.get(GetExtractionUseCase).execute(input);
  expect(result).toBeInstanceOf(Extraction);
  await expect(bus.execute('extraction.get.v1', input)).resolves.toStrictEqual({
    status: 'completed',
    relationshipStatus: 'completed',
    items: [],
  });
  getExtraction.mockResolvedValueOnce(null);
  await expect(bus.execute('extraction.get.v1', input)).resolves.toBeNull();
  expect(getExtraction).toHaveBeenLastCalledWith(input);
});

it('maps extracted records through the same domain items as individual reads', async () => {
  const input = { ...viewer, meetingId: meeting.id };
  const record = {
    id: 'item',
    type: 'decision' as const,
    work: null,
    summary: 'Publish the report',
    assignees: [],
    deadline: null,
    review: 'confirmed' as const,
    version: 1,
    canEdit: false,
    canShare: false,
    canReview: false,
    reviewReason: null,
    evidence: [1],
    history: null,
    recipients: null,
  };
  getExtraction.mockResolvedValue({
    status: 'completed',
    relationshipStatus: 'completed',
    items: [record],
  });
  const result = await app.get(GetExtractionUseCase).execute(input);
  expect(result?.items[0]).toBeInstanceOf(Item);
  const response = await app
    .get<EventBus<WorkspaceMessages>>(EventBus)
    .execute('extraction.get.v1', input);
  expect(response).toMatchObject({ items: [{ id: record.id, evidence: [1] }] });
  expect(response?.items[0]).not.toHaveProperty('data');
});

it('acknowledges a retry only after the owner has claimed a failed run', async () => {
  const input = {
    ...viewer,
    userId: meeting.ownerId,
    organizationId: meeting.organizationId,
    meetingId: meeting.id,
  };
  getExtraction.mockResolvedValueOnce({
    status: 'queued',
    items: [],
    relationshipStatus: null,
  });
  retryExtraction.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  await expect(
    bus.execute('extraction.retry.v1', input),
  ).resolves.toMatchObject({ status: 'queued', items: [] });
  await expect(bus.execute('extraction.retry.v1', input)).resolves.toBeNull();
  expect(retryExtraction).toHaveBeenLastCalledWith(input);
});
