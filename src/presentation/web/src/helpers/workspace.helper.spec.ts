import { expect, test } from 'vitest';
import { WorkspaceHelper } from './workspace.helper';

test.each([
  [0, '00:00'],
  [59_999, '00:59'],
  [60_000, '01:00'],
  [3_600_000, '1:00:00'],
  [7_486_300, '2:04:46'],
] as const)('formats a turn starting at %i ms', (startMs, timestamp) => {
  expect(WorkspaceHelper.timestamp(startMs)).toBe(timestamp);
});
