import type { RelationshipInput } from '../types';
import { RetrievalHelper } from './retrieval.helper';

const original = {
  meetingId: 'old-meeting',
  id: 'secret-record',
  version: 1,
  startedAt: new Date('2026-10-08'),
  title: 'Atelier',
  summary: 'Rédiger le compte rendu de l’atelier.',
  type: 'action' as const,
  assignees: ['Inès'],
  review: 'confirmed' as const,
  evidence: [850],
  profile: {
    overview: 'Private context',
    topics: ['Atelier'],
    entities: ['Albane'],
  },
};
const input: RelationshipInput = {
  meeting: {
    id: 'current',
    title: 'Albane',
    startedAt: new Date('2026-10-12'),
    organizationId: 'org',
    languages: ['fr'],
  },
  items: [
    ...Array.from({ length: 40 }, (_, i) => ({
      ...original,
      id: 'other-' + i,
      profile: undefined,
      summary: 'Préparer les dossiers.',
    })),
    original,
  ],
  turns: [
    'Et le compte rendu ?',
    'Je le rédige à partir de l’enregistrement.',
  ].map((text, index) => ({
    position: index + 1,
    speaker: index ? 'Inès' : 'Hugo',
    text,
    startMs: index,
    endMs: index + 1,
  })),
};

it('finds older obligations before recent noise with local references and no historical evidence', () => {
  const results = RetrievalHelper.rank(input);
  expect(results).toHaveLength(20);
  expect(results[0]).toBe(original);
  const history = RetrievalHelper.history(results);
  expect(history[0][0]).toBe(101);
  expect(JSON.stringify(history)).not.toMatch(
    /secret-record|old-meeting|Private context|850/,
  );
});

it('boosts immediate neighbors within scope and ignores edges to unseen records', () => {
  const results = RetrievalHelper.rank(input, [
    { source: original.id, target: 'other-35' },
    { source: 'other-35', target: 'other-36' },
    { source: original.id, target: 'unseen' },
  ]);
  expect(results[1].id).toBe('other-35');
  expect(results.map((x) => x.id)).not.toContain('unseen');
  expect(results.map((x) => x.id)).not.toContain('other-36');
});

it('limits the encoded history including multibyte metadata and produces a bounded plain search query', () => {
  const items = input.items.map((item) => ({
    ...item,
    title: 'é'.repeat(1600),
  }));
  const history = RetrievalHelper.history(RetrievalHelper.limit(items));
  expect(history.length).toBeGreaterThan(0);
  expect(Buffer.byteLength(JSON.stringify(history))).toBeLessThanOrEqual(12288);
  expect(
    RetrievalHelper.query([
      { ...input.turns[0], text: "l’Équipe & !('Rouen') | ..." },
    ]),
  ).toBe('equipe:* | rouen');
});

it('skips an oversized entry without discarding smaller relevant matches', () => {
  const tooLarge = { ...original, title: 'é'.repeat(6500) };
  expect(RetrievalHelper.limit([tooLarge, original])).toEqual([original]);
});
