import type { RelationshipRecord } from '../models';
import { ReviewRelationshipUseCase } from './review-relationship.use-case';

const request = {
  organizationId: 'org',
  userId: 'owner',
  meetingId: 'later',
  relationId: 'r',
  accept: true,
};
const endpoint = {
  meetingId: 'later',
  title: 'Later',
  startedAt: '2026-10-12T10:00:00Z',
  itemId: 'first',
  type: 'action',
  summary: 'Fix date',
} as const;
const record: RelationshipRecord = {
  id: 'r',
  kind: 'BLOCKS',
  source: endpoint,
  target: { ...endpoint, itemId: 'second', summary: 'Book travel' },
  evidenceMeetingId: 'later',
  evidence: [1],
  reason: 'Check order',
  suggested: true,
  sourceStatus: 'open',
  targetStatus: 'open',
  pending: false,
  owner: true,
};

it.each([
  { change: { owner: false }, accept: true, allowed: false },
  { change: { suggested: false }, accept: false, allowed: false },
  { change: { pending: true }, accept: true, allowed: false },
  { change: { pending: true }, accept: false, allowed: true },
  { change: { sourceStatus: 'cancelled' }, accept: true, allowed: false },
  { change: { sourceStatus: 'cancelled' }, accept: false, allowed: true },
  { change: {}, accept: true, allowed: true },
])(
  'checks review rights independently of the linked items %o',
  async ({ change, accept, allowed }) => {
    const port = {
      traverseRelationships: vi.fn(),
      listRelationships: vi.fn().mockResolvedValue([{ ...record, ...change }]),
      reviewRelationship: vi.fn().mockResolvedValue(true),
    };
    const result = await new ReviewRelationshipUseCase(port).execute({
      ...request,
      accept,
    });
    expect(port.listRelationships).toHaveBeenCalledWith({
      organizationId: 'org',
      userId: 'owner',
      meetingId: 'later',
      relationId: 'r',
    });
    expect(result.saved).toBe(allowed);
    expect(port.reviewRelationship).toHaveBeenCalledTimes(allowed ? 1 : 0);
  },
);
