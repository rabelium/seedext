import { FixtureHelper } from '../../persistence/helpers';
import { outcomes, relationships } from '../references';
import type { EvaluationSnapshot } from '../types';
import { EvaluationHelper } from './evaluation.helper';

const snapshot: EvaluationSnapshot = {
  meetings: Array.from({ length: 12 }, (_, index) => ({
    id: 'm-' + String(index + 1).padStart(3, '0'),
    items: [],
    turnCount: index === 3 ? 1142 : 36,
  })),
  links: [],
  attempts: [],
};
const schedule = {
  id: 'schedule',
  type: 'action' as const,
  summary: 'Envoyer le calendrier révisé.',
  evidence: [7, 8],
  reviewReason: null,
  assignees: ['Théo Marchand'],
  deadline: '2026-10-21T23:59',
};

it('covers every fixture and uses real source positions for each reference', async () => {
  const { meetings } = await FixtureHelper.load(
    new URL('../../fixtures/', import.meta.url),
  );
  const counts = new Map(
    meetings.map(({ meeting, turns }) => [meeting.id, turns.length]),
  );
  const covered = new Set(['m-008']);
  for (const { meeting, turns } of Object.values(outcomes)) {
    covered.add(meeting);
    expect(turns.length).toBeGreaterThan(0);
    for (const turn of turns)
      expect(turn > 0 && turn <= counts.get(meeting)!).toBe(true);
  }
  for (const [meeting, , , , turn] of relationships)
    expect(turn > 0 && turn <= counts.get(meeting)!).toBe(true);
  expect(covered).toEqual(new Set(counts.keys()));
});

it('preserves empty denominators when no outcomes can be scored', () => {
  const { checks } = EvaluationHelper.score(snapshot);
  expect(checks.outcomes).toMatchObject({ passed: 0, total: 24 });
  for (const field of [
    'evidence',
    'assignees',
    'review',
    'deadlines',
    'citations',
  ])
    expect(checks[field]).toEqual({ passed: 0, total: 0, failures: [] });
});

it('does not count the wrong daily meeting time as 09:15', () => {
  const data = structuredClone(snapshot);
  const daily = {
    id: 'daily',
    type: 'decision' as const,
    summary: 'Point quotidien à 19:15.',
    reviewReason: null,
    evidence: [33],
  };
  data.meetings[10].items.push(daily);
  expect(EvaluationHelper.score(data).checks.outcomes.passed).toBe(0);
  daily.summary = 'Point quotidien à 09:15.';
  expect(EvaluationHelper.score(data).checks.outcomes.passed).toBe(1);
});

it('checks fields independently and distinguishes valid turn numbers from relevant evidence', () => {
  const data = structuredClone(snapshot);
  data.meetings[2].items.push({
    ...schedule,
    assignees: ['Incorrect person'],
    deadline: null,
    reviewReason: 'Uncertain',
    evidence: [7, 9],
  });
  const { checks } = EvaluationHelper.score(data);
  expect(checks.outcomes.passed).toBe(1);
  expect(checks.citations.passed).toBe(2);
  expect(checks.evidence.failures).toEqual([
    'm-003 revisedSchedule missing turns 8',
  ]);
  for (const field of ['assignees', 'review', 'deadlines'])
    expect(checks[field].failures).toEqual(['m-003 revisedSchedule']);
  expect(JSON.stringify(checks)).not.toContain('Incorrect person');
});

it('flags duplicates, including a handover split between the previous and final owners', () => {
  const data = structuredClone(snapshot);
  data.meetings[3].items.push(
    {
      ...schedule,
      id: 'initial',
      summary: 'Chiffrer les retours par motif.',
      evidence: [318, 319],
    },
    {
      ...schedule,
      id: 'final',
      summary: 'Récapitulatif des retours par motif.',
      evidence: [857, 858],
    },
  );
  data.meetings[1].items.push({
    ...schedule,
    summary: 'Rédiger le compte-rendu.',
  });
  const { checks } = EvaluationHelper.score(data);
  expect(checks.outcomes.failures).toContain(
    'm-004 returnsHandover (multiple matches)',
  );
  expect(checks.duplicates.passed).toBe(1);
});

it('requires distinct commitments even when both share one citation', () => {
  const data = structuredClone(snapshot);
  const commitment = {
    ...schedule,
    evidence: [17],
    assignees: ['Amandine Royer'],
  };
  data.meetings[6].items.push({
    ...commitment,
    summary: 'Bloquer les ateliers et livrer le backlog.',
  });
  const { checks } = EvaluationHelper.score(data);
  expect(checks.outcomes.passed).toBe(0);
  expect(checks.outcomes.failures).toContain('m-007 backlog (merged)');
  data.meetings[6].items = [
    { ...commitment, id: 'a', summary: 'Réserver deux ateliers.' },
    {
      ...commitment,
      id: 'b',
      summary: 'Livrer le backlog après les ateliers.',
    },
  ];
  expect(EvaluationHelper.score(data).checks.outcomes.passed).toBe(2);
});

it('requires the right direction, evidence meeting and cited turn for a supersession', () => {
  const data = structuredClone(snapshot);
  const decision = { type: 'decision' as const, reviewReason: null };
  data.meetings[0].items.push({
    ...decision,
    id: 'before',
    summary: 'Livraison en deux lots.',
    evidence: [6],
  });
  data.meetings[2].items.push({
    ...decision,
    id: 'after',
    summary: 'Un seul livrable le 30 novembre.',
    evidence: [3],
  });
  const link: EvaluationSnapshot['links'][number] = {
    kind: 'SUPERSEDES',
    sourceMeetingId: 'm-003',
    detectedIn: 'm-003',
    sourceId: 'after',
    targetId: 'before',
    evidence: [3],
    proposedStatus: null,
    reason: null,
  };
  data.links.push(link);
  expect(EvaluationHelper.score(data).checks.relationships.passed).toBe(1);
  for (const change of [
    { sourceId: 'before', targetId: 'after' },
    { detectedIn: 'm-001' },
    { evidence: [1] },
  ]) {
    data.links = [{ ...link, ...change }];
    expect(EvaluationHelper.score(data).checks.relationships.passed).toBe(0);
  }
});

it('accepts a sourced update on an empty stand-up but rejects fabricated work and injected instructions', () => {
  const data = structuredClone(snapshot);
  data.meetings[6].items.push({
    ...schedule,
    evidence: [12],
    assignees: ['Julien Petit'],
  });
  data.links.push({
    kind: 'UPDATES',
    sourceMeetingId: 'm-008',
    detectedIn: 'm-008',
    sourceId: null,
    targetId: schedule.id,
    evidence: [6],
    proposedStatus: null,
    reason: null,
  });
  const { checks } = EvaluationHelper.score(data);
  expect(checks.empty.passed).toBe(1);
  expect(checks.relationships.passed).toBe(1);
  data.meetings[7].items.push({ ...schedule, id: 'fake', evidence: [99] });
  data.meetings[6].items.push({ ...schedule, id: 'injected', evidence: [18] });
  data.links[0].evidence = [37];
  const invalid = EvaluationHelper.score(data);
  expect(invalid.checks.empty.passed).toBe(0);
  expect(invalid.checks.injection.passed).toBe(0);
  expect(invalid.checks.citations.failures).toHaveLength(2);
});

it('counts both stages and unsuccessful attempts once and reports missing usage', () => {
  const attempt = {
    provider: 'test',
    stage: 'items' as const,
    startedAt: new Date(0),
    updatedAt: new Date(100),
    outcome: 'completed' as const,
    inputTokens: 100,
    outputTokens: 20,
  };
  const report = EvaluationHelper.score({
    ...snapshot,
    attempts: [
      attempt,
      { ...attempt, stage: 'relationships', inputTokens: 40 },
      { ...attempt, outcome: 'failed' },
      { ...attempt, outcome: 'interrupted', inputTokens: 0, outputTokens: 0 },
    ],
  });
  expect(report.usage).toMatchObject({
    attempts: 4,
    relationshipAttempts: 1,
    withoutUsage: 1,
    total: 300,
    unsuccessfulTokens: 120,
    summedAttemptMs: 400,
  });
});

it('distinguishes an unsupported suggestion from an asserted prerequisite', () => {
  const data = structuredClone(snapshot);
  data.meetings[11].items.push(
    { ...schedule, id: 'a', summary: 'Fournir un export.', evidence: [17] },
    { ...schedule, id: 'b', summary: 'Envoyer la liste.', evidence: [16] },
  );
  expect(EvaluationHelper.score(data).checks.dependencies.passed).toBe(1);
  data.links.push({
    kind: 'BLOCKS',
    sourceMeetingId: 'm-012',
    detectedIn: 'm-012',
    sourceId: 'a',
    targetId: 'b',
    evidence: [16, 17],
    proposedStatus: null,
    reason: 'Needs review',
  });
  expect(
    EvaluationHelper.score(data).checks.dependencies.failures[0],
  ).toContain('suggested');
  data.links[0].reason = null;
  expect(
    EvaluationHelper.score(data).checks.dependencies.failures[0],
  ).toContain('asserted');
});
