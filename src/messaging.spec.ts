import { Test } from '@nestjs/testing';
import { CqrsModule, EventBus } from '@rabelium/cqrs';
import type { WorkspaceQueries } from '@seedext/api';
import {
  ApplicationModule,
  type DirectoryHandler,
  type MeetingsHandler,
} from '@seedext/application';
import {
  DomainModule,
  GetTranscriptUseCase,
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
import type { WorkspaceQueryHandler } from '@seedext/infrastructure';
import { InfrastructureQueryAdapter, type QueryMessage } from './adapters';

it('keeps API messages aligned with the application handlers’ inputs and mapped responses', () => {
  expectTypeOf<WorkspaceQueries>().toEqualTypeOf<{
    'directory.organizations.v1': QueryMessage<
      DirectoryHandler['organizations']
    >;
    'directory.users.v1': QueryMessage<DirectoryHandler['users']>;
    'meetings.visible.v1': QueryMessage<MeetingsHandler['meetings']>;
    'meetings.transcript.v1': QueryMessage<MeetingsHandler['transcript']>;
  }>();
});

it('keeps the domain query port aligned with persistence handlers', () => {
  expectTypeOf<{
    listOrganizations: WorkspaceQueryHandler['organizations'];
    listUsers: WorkspaceQueryHandler['users'];
    listMeetings: WorkspaceQueryHandler['meetings'];
    getTranscript: WorkspaceQueryHandler['transcript'];
  }>().toExtend<DirectoryQueries & MeetingQueries>();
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
    ApplicationModule.register(
      DomainModule.register(InfrastructureQueryAdapter),
    ),
  ],
}).compile();
const bus = app.get(EventBus);
const checkHealth = vi.fn(() => true);
const listMeetings = vi.fn(() => [meeting]);
const getTranscript = vi.fn<() => (typeof turn)[] | null>(() => [turn]);

beforeAll(async () => {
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
