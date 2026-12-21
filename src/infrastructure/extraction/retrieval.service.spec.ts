import { vi } from 'vitest';
import type { EntityManager } from 'typeorm';
import type { GraphService } from '../graph';
import type { Meeting } from '../persistence/entities';
import { RetrievalService } from './retrieval.service';

const meeting = { id: 'current', title: 'Review' } as Meeting;
const item = {
  meetingId: 'past',
  id: 'authorized',
  version: 1,
  title: 'Prior',
  startedAt: new Date('2026-10-10'),
  summary: 'Review the minutes',
  assignees: [],
  evidence: [1],
  review: 'confirmed' as const,
  type: 'decision' as const,
  sharedAudience: true,
};
const restricted = { ...item, id: 'owner-only', sharedAudience: false };

it('restricts generation to common readers and permits narrower links in the separate stage', async () => {
  const graph = { neighbors: vi.fn().mockResolvedValue([]) };
  const db = {
    findOneByOrFail: vi.fn().mockResolvedValue({ version: 4, published: 4 }),
    query: vi.fn(),
  };
  const service = new RetrievalService(graph as unknown as GraphService);
  vi.spyOn(service, 'candidates').mockResolvedValue([item, restricted]);
  const history = await service.retrieve(
    db as unknown as EntityManager,
    meeting,
    [],
    'items',
  );
  expect(history).toEqual({ items: [item], combined: false });
  expect(graph.neighbors).toHaveBeenCalledWith([item.id], 4);
  const links = await service.retrieve(
    db as unknown as EntityManager,
    meeting,
    [],
    'relationships',
  );
  expect(links.items).toEqual([item, restricted]);
  expect(db.query).not.toHaveBeenCalled();
});

it('falls back to authorized relational edges for an unpublished projection', async () => {
  const graph = { neighbors: vi.fn() };
  const db = {
    findOneByOrFail: vi.fn().mockResolvedValue({ version: 5, published: 4 }),
    query: vi.fn().mockResolvedValue([]),
  };
  const service = new RetrievalService(graph as unknown as GraphService);
  vi.spyOn(service, 'candidates').mockResolvedValue([item, restricted]);
  await service.retrieve(db as unknown as EntityManager, meeting, [], 'items');
  expect(graph.neighbors).not.toHaveBeenCalled();
  expect(db.query).toHaveBeenCalledWith(
    expect.stringContaining('current_relations'),
    [[item.id]],
  );
});

it.each([
  { rows: [] },
  { rows: [{ ...item, version: 2 }] },
  { rows: [{ ...item, sharedAudience: false }] },
])(
  'rejects a revoked grant, a changed item or a broader audience %#',
  async ({ rows }) => {
    const service = new RetrievalService();
    vi.spyOn(service, 'candidates').mockResolvedValue(rows);
    await expect(
      service.verify(
        {} as EntityManager,
        meeting,
        { combined: true, items: [item] },
        'items',
      ),
    ).rejects.toThrow('context changed');
  },
);
