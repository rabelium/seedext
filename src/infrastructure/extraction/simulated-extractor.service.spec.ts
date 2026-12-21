import { vi } from 'vitest';
import { DeadlineHelper, FixtureHelper } from '../persistence/helpers';
import { ExtractionHelper } from './helpers';
import { SimulatedExtractorService } from './simulated-extractor.service';
import type { ExtractionInput, ExtractionResult } from './types';

vi.mock('node:timers/promises', () => ({
  setTimeout: vi.fn().mockResolvedValue(undefined),
}));

it('validates every simulated response against its meeting and ordered transcript', async () => {
  const fixtures = new URL('../fixtures/', import.meta.url);
  const { meetings } = await FixtureHelper.load(fixtures);
  const simulator = new SimulatedExtractorService({ failOnce: '', fixtures });
  const signal = new AbortController().signal;
  const candidates: ExtractionResult['items'] = [];
  for (const { meeting, turns } of meetings) {
    const input: ExtractionInput = {
      meetingId: meeting.id,
      startedAt: meeting.startedAt.toISOString(),
      timeZone: DeadlineHelper.timeZone,
      attempt: 1,
      turns,
      fingerprint: ExtractionHelper.fingerprint(turns),
    };
    const output = await simulator.extract(input, signal);
    const result = ExtractionHelper.validate(input, output);
    expect(result).toEqual(output);
    candidates.push(...result.items);
    for (const change of [
      { startedAt: '2026-01-01T00:00:00Z' },
      { fingerprint: 'changed' },
    ]) {
      await expect(
        simulator.extract({ ...input, ...change }, signal),
      ).rejects.toThrow('Unsupported simulated transcript');
    }
  }
  expect(candidates.filter((item) => item.type === 'decision')).toHaveLength(
    35,
  );
  const actions = candidates.filter((item) => item.type === 'action');
  expect(actions).toHaveLength(73);
  expect(actions.filter((item) => item.deadline !== null)).toHaveLength(41);
});
