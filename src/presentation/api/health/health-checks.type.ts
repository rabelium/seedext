import type { Message } from '@rabelium/cqrs';

export const healthChecks = [
  'health.application.v1',
  'health.domain.v1',
  'health.infrastructure.v1',
] as const;

export type HealthChecks = Record<
  (typeof healthChecks)[number],
  Message<void, true>
>;
